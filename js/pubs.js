// Finding pubs (OpenStreetMap via Overpass + Nominatim) and judging how well each suits a session.
// The network functions take an optional fetch so they can be tested with mocked responses.

const OVERPASS_URL = "https://overpass-api.de/api/interpreter";
const NOMINATIM_URL = "https://nominatim.openstreetmap.org/search";

export function buildOverpassQuery(lat, lon, radiusM) {
  const r = Math.round(radiusM);
  return `[out:json][timeout:25];
(
  node["amenity"~"^(pub|bar)$"](around:${r},${lat},${lon});
  way["amenity"~"^(pub|bar)$"](around:${r},${lat},${lon});
);
out center tags;`;
}

export function haversineKm(lat1, lon1, lat2, lon2) {
  const toRad = (d) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function parseOverpass(json, origin) {
  const seen = new Set();
  const pubs = [];
  for (const el of json.elements || []) {
    const tags = el.tags || {};
    if (!tags.name) continue; // unnamed bars are no use for a pitch
    const lat = el.lat ?? el.center?.lat;
    const lon = el.lon ?? el.center?.lon;
    if (lat == null || lon == null) continue;
    const key = `${tags.name.toLowerCase()}|${lat.toFixed(3)}|${lon.toFixed(3)}`;
    if (seen.has(key)) continue;
    seen.add(key);
    pubs.push({
      id: `${el.type}/${el.id}`,
      name: tags.name,
      lat,
      lon,
      distanceKm: origin ? haversineKm(origin.lat, origin.lon, lat, lon) : null,
      tags,
    });
  }
  return pubs;
}

export async function geocode(query, fetchImpl = fetch) {
  const url = `${NOMINATIM_URL}?format=json&limit=1&q=${encodeURIComponent(query)}`;
  const res = await fetchImpl(url, { headers: { Accept: "application/json" } });
  if (!res.ok) throw new Error(`Place search failed (${res.status})`);
  const list = await res.json();
  if (!list.length) throw new Error(`Couldn't find "${query}". Try a town and country.`);
  return { lat: Number(list[0].lat), lon: Number(list[0].lon), label: list[0].display_name };
}

export async function findPubs({ lat, lon, radiusKm = 3 }, fetchImpl = fetch) {
  const body = "data=" + encodeURIComponent(buildOverpassQuery(lat, lon, radiusKm * 1000));
  const res = await fetchImpl(OVERPASS_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body,
  });
  if (!res.ok) throw new Error(`Pub search failed (${res.status}). The map service may be busy; try again in a minute.`);
  const json = await res.json();
  return parseOverpass(json, { lat, lon });
}

// ---- Judging a pub -------------------------------------------------------

const TRAD_NAME = /\b(inn|arms|tavern|tap|snug|bar & grocer|lounge|house|head|anchor|harp|shamrock|thistle|o'|mc|mac)\b/i;

export function pubTraits(pub) {
  const t = pub.tags || {};
  const yes = (v) => v === "yes" || v === "regular" || v === "live";
  const music = t.live_music || t["music:live"] || "";
  const genre = (t.music || t["music:genre"] || t.live_music_genre || "").toLowerCase();
  return {
    isBar: t.amenity === "bar",
    liveMusic: yes(music) || /folk|trad|irish|celtic|session/.test(genre),
    tradMusic: /folk|trad|irish|celtic|scottish|session|bluegrass|old.?time/.test(genre),
    noMusic: music === "no",
    foodLed: t.food === "yes" || !!t.cuisine || t.kitchen === "yes",
    realAle: t.real_ale === "yes" || t.microbrewery === "yes" || !!t.brewery,
    garden: t.beer_garden === "yes" || t.outdoor_seating === "yes",
    sports: t.sport != null || t.television === "yes" || /sports/i.test(t.name || ""),
    nightclub: /club|disco|dj/i.test(genre) || t.amenity === "nightclub",
    accessible: t.wheelchair === "yes",
    tradName: TRAD_NAME.test(pub.name || ""),
    hasContact: !!(t.phone || t["contact:phone"] || t.email || t["contact:email"] || t.website || t["contact:website"]),
    website: t.website || t["contact:website"] || null,
    phone: t.phone || t["contact:phone"] || null,
    email: t.email || t["contact:email"] || null,
    facebook: t["contact:facebook"] || null,
    openingHours: t.opening_hours || null,
  };
}

// Returns { score 0-100, reasons: [{text, good}] }.
export function scorePub(pub, profile = {}) {
  const tr = pubTraits(pub);
  let score = 50;
  const reasons = [];
  const add = (pts, text) => {
    score += pts;
    reasons.push({ text, good: pts >= 0 });
  };

  if (tr.tradMusic) add(25, "Already known for folk/trad music");
  else if (tr.liveMusic) add(15, "Hosts live music: the landlord already sees the value");
  if (tr.noMusic) add(-25, "Listed as no live music");
  if (tr.isBar) add(-10, "Bar rather than pub: often louder, with a younger crowd and DJs");
  else add(5, "Traditional pub");
  if (tr.tradName) add(5, "Old-school name: often a good sign for a session pub");
  if (tr.realAle) add(5, "Real ale / craft drinkers: tend to like acoustic music");
  if (tr.foodLed) add(-5, "Food-led: you'll need to start after the dinner rush");
  if (tr.sports) add(-15, "Sports screens: match nights will drown you out");
  if (tr.nightclub) add(-20, "Club / DJ nights");
  if (tr.garden) add(3, "Beer garden: room for summer sessions");
  if (tr.hasContact) add(3, "Contact details listed, so easy to follow up");
  if (tr.accessible) add(2, "Wheelchair accessible");

  if (pub.distanceKm != null) {
    if (pub.distanceKm <= 1) add(5, "Walking distance");
    else if (pub.distanceKm > 5) add(-5, "A trek from you, so harder to show up every week");
  }
  if (profile.level === "beginner" && tr.tradMusic) {
    reasons.push({ text: "Existing session here? Ask whether they'd welcome a slow session before theirs instead of competing", good: true });
  }

  return { score: Math.max(0, Math.min(100, Math.round(score))), reasons, traits: tr };
}

export function rankPubs(pubs, profile) {
  return pubs
    .map((p) => ({ ...p, ...scorePub(p, profile) }))
    .sort((a, b) => b.score - a.score || (a.distanceKm ?? 0) - (b.distanceKm ?? 0));
}

// For pubs entered by hand when the map has nothing (or the user already knows the place).
export function manualPub({ name, notes = {} }) {
  const tags = { amenity: "pub", name };
  if (notes.liveMusic) tags.live_music = "yes";
  if (notes.trad) tags.music = "folk";
  if (notes.food) tags.food = "yes";
  if (notes.sports) tags.television = "yes";
  if (notes.garden) tags.beer_garden = "yes";
  if (notes.realAle) tags.real_ale = "yes";
  return { id: `manual/${Date.now()}`, name, lat: null, lon: null, distanceKm: null, tags, manual: true };
}
