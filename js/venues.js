// Finding venues (OpenStreetMap via Overpass + Nominatim) and judging how well each suits a jam.
// Network functions take an optional fetch so they can be tested with mocked responses.
import { styleOf } from "./data/styles.js";

const OVERPASS_URL = "https://overpass-api.de/api/interpreter";
const NOMINATIM_URL = "https://nominatim.openstreetmap.org/search";

// group decides which approach plan applies: pub | cafe | hall | library | arts
export const VENUE_TYPES = {
  pub: {
    label: "Pubs & bars", short: "Pub", icon: "🍺", group: "pub",
    osm: [["amenity", "pub|bar"]],
    contact: "landlord or manager",
    money: "Free. The pub earns from the bar, so you just need to bring people in on a quiet night.",
  },
  cafe: {
    label: "Cafés", short: "Café", icon: "☕", group: "cafe",
    osm: [["amenity", "cafe"]],
    contact: "owner or manager",
    money: "Usually free. Players buy coffee and cake; the café gets a busy evening it would otherwise close for, or a lively weekend morning.",
  },
  community: {
    label: "Community centres & halls", short: "Community centre", icon: "🏛️", group: "hall",
    osm: [["amenity", "community_centre|social_centre"]],
    contact: "centre manager or bookings officer",
    money: "Room hire, often at a discounted community-group rate. Cover it with a small sub on the door (say £3–5) or a local community grant.",
  },
  gym: {
    label: "Gyms & sports halls", short: "Sports hall", icon: "🏟️", group: "hall",
    osm: [["leisure", "sports_centre|fitness_centre|sports_hall"]],
    contact: "duty manager or bookings team",
    money: "Studio or hall hire. Off-peak evening rates can be cheap. Split it with a small sub on the door.",
  },
  library: {
    label: "Libraries", short: "Library", icon: "📚", group: "library",
    osm: [["amenity", "library"]],
    contact: "events or community librarian",
    money: "Usually free. Libraries run community events programmes and often promote them for you.",
  },
  arts: {
    label: "Arts centres & music schools", short: "Arts centre", icon: "🎭", group: "arts",
    osm: [["amenity", "arts_centre|music_school"]],
    contact: "programmer or education/outreach officer",
    money: "Could be room hire, a door split, or a fee if they put it in their programme.",
  },
  church: {
    label: "Church & parish halls", short: "Church hall", icon: "⛪", group: "hall",
    osm: [["amenity", "place_of_worship"]],
    contact: "parish office or hall bookings secretary",
    money: "Hall hire, usually cheap for community groups. Cover it with a small sub or a donation tin.",
  },
};

export const DEFAULT_VENUE_TYPES = ["pub", "cafe", "community", "gym"];

export function classifyVenue(tags = {}) {
  for (const [id, t] of Object.entries(VENUE_TYPES)) {
    if (t.osm.some(([k, v]) => tags[k] && new RegExp(`^(${v})$`).test(tags[k]))) return id;
  }
  return "pub";
}

export function buildOverpassQuery(lat, lon, radiusM, types = DEFAULT_VENUE_TYPES) {
  const r = Math.round(radiusM);
  const lines = [];
  for (const id of types) {
    for (const [k, v] of VENUE_TYPES[id]?.osm || []) {
      lines.push(`  nwr["${k}"~"^(${v})$"](around:${r},${lat},${lon});`);
    }
  }
  return `[out:json][timeout:25];\n(\n${lines.join("\n")}\n);\nout center tags;`;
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
  const venues = [];
  for (const el of json.elements || []) {
    const tags = el.tags || {};
    if (!tags.name) continue; // unnamed places are no use for a pitch
    const lat = el.lat ?? el.center?.lat;
    const lon = el.lon ?? el.center?.lon;
    if (lat == null || lon == null) continue;
    const key = `${tags.name.toLowerCase()}|${lat.toFixed(3)}|${lon.toFixed(3)}`;
    if (seen.has(key)) continue;
    seen.add(key);
    venues.push({
      id: `${el.type}/${el.id}`,
      name: tags.name,
      type: classifyVenue(tags),
      lat,
      lon,
      distanceKm: origin ? haversineKm(origin.lat, origin.lon, lat, lon) : null,
      tags,
    });
  }
  return venues;
}

export async function geocode(query, fetchImpl = fetch) {
  const url = `${NOMINATIM_URL}?format=json&limit=1&q=${encodeURIComponent(query)}`;
  const res = await fetchImpl(url, { headers: { Accept: "application/json" } });
  if (!res.ok) throw new Error(`Place search failed (${res.status})`);
  const list = await res.json();
  if (!list.length) throw new Error(`Couldn't find "${query}". Try a town and country.`);
  return { lat: Number(list[0].lat), lon: Number(list[0].lon), label: list[0].display_name };
}

export async function findVenues({ lat, lon, radiusKm = 3, types = DEFAULT_VENUE_TYPES }, fetchImpl = fetch) {
  if (!types.length) throw new Error("Pick at least one kind of venue.");
  const body = "data=" + encodeURIComponent(buildOverpassQuery(lat, lon, radiusKm * 1000, types));
  const res = await fetchImpl(OVERPASS_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body,
  });
  if (!res.ok) throw new Error(`Venue search failed (${res.status}). The map service may be busy; try again in a minute.`);
  return parseOverpass(await res.json(), { lat, lon });
}

// ---- Judging a venue ------------------------------------------------------

const TRAD_NAME = /\b(inn|arms|tavern|snug|head|anchor|harp|shamrock|thistle)\b|\b(o'|mc|mac)/i;
const LOUD_STYLES = new Set(["blues", "rock", "jazz"]);

export function venueTraits(venue, style = "irish") {
  const t = venue.tags || {};
  const type = venue.type || classifyVenue(t);
  const yes = (v) => v === "yes" || v === "regular" || v === "live";
  const music = t.live_music || t["music:live"] || "";
  const genre = (t.music || t["music:genre"] || t.live_music_genre || "").toLowerCase();
  return {
    type,
    group: VENUE_TYPES[type]?.group || "pub",
    isBar: t.amenity === "bar",
    liveMusic: yes(music) || genre.length > 0 && !/dj|club|disco/.test(genre),
    genreMatch: genre.length > 0 && styleOf(style).genre.test(genre),
    noMusic: music === "no",
    foodLed: (type === "pub" || type === "cafe") && (t.food === "yes" || !!t.cuisine || t.kitchen === "yes"),
    realAle: t.real_ale === "yes" || t.microbrewery === "yes" || !!t.brewery,
    garden: t.beer_garden === "yes" || t.outdoor_seating === "yes",
    sports: type === "pub" && (t.sport != null || t.television === "yes" || /sports/i.test(t.name || "")),
    nightclub: /club|disco|dj/i.test(genre) || t.amenity === "nightclub",
    accessible: t.wheelchair === "yes",
    tradName: type === "pub" && TRAD_NAME.test(venue.name || ""),
    hasContact: !!(t.phone || t["contact:phone"] || t.email || t["contact:email"] || t.website || t["contact:website"]),
    website: t.website || t["contact:website"] || null,
    phone: t.phone || t["contact:phone"] || null,
    email: t.email || t["contact:email"] || null,
    facebook: t["contact:facebook"] || null,
    openingHours: t.opening_hours || null,
  };
}

// How well each kind of venue fits each goal, with the reason shown to the user.
const TYPE_FIT = {
  pub: {
    budding: [-5, "Pubs can feel exposed for nervous first-timers, so pick a back room or a quiet night"],
    pro: [10, "Pubs are the natural home of a proper session"],
    community: [5, "The local pub is where the community already meets"],
  },
  cafe: {
    budding: [10, "Cafés are low-pressure, sober and good for learners"],
    pro: [-10, "Cafés rarely suit a full-volume, late-running session"],
    community: [10, "Cafés welcome all ages, including families and non-drinkers"],
  },
  community: {
    budding: [20, "Community centres are built for groups like learners' nights"],
    pro: [-5, "Community centres lack the buzz of a bar for a pro session"],
    community: [20, "Community centres are open to everyone, and that's their whole purpose"],
  },
  gym: {
    budding: [5, "Sports halls have bookable rooms with no audience pressure"],
    pro: [-10, "Sports halls have no atmosphere for a pro session"],
    community: [5, "Sports halls have bookable space, and leisure centres like community activities"],
  },
  library: {
    budding: [10, "Libraries run free learning events and will often promote them"],
    pro: [-15, "Libraries need quiet, early events, which doesn't suit a pro session"],
    community: [15, "Libraries are free, central and family-friendly"],
  },
  arts: {
    budding: [10, "Arts centres and music schools have learners on the doorstep"],
    pro: [15, "Arts centres programme quality music and have an audience"],
    community: [5, "Arts centres often have outreach budgets for community music"],
  },
  church: {
    budding: [10, "Church halls are cheap to hire and quiet: good for learners"],
    pro: [-5, "Church halls don't draw a pro crowd"],
    community: [15, "Parish halls are a classic community space"],
  },
};

// Returns { score 0-100, reasons: [{text, good}], traits }.
export function scoreVenue(venue, profile = {}) {
  const style = profile.style || "irish";
  const goal = profile.goal || "community";
  const tr = venueTraits(venue, style);
  let score = 50;
  const reasons = [];
  const add = (pts, text) => {
    score += pts;
    reasons.push({ text, good: pts >= 0 });
  };

  const [fit, why] = TYPE_FIT[tr.type]?.[goal] || [0, null];
  if (why) add(fit, why);

  if (tr.genreMatch) add(25, `Already known for ${styleOf(style).adjective} music`);
  else if (tr.liveMusic) add(15, "Hosts live music: they already see the value");
  if (tr.noMusic) add(-25, "Listed as no live music");

  const loud = LOUD_STYLES.has(style);
  if (loud && (tr.type === "library" || tr.type === "cafe")) add(-15, "Too quiet a space for amps and drums");
  if (loud && tr.group === "hall") add(5, "A hall can take amps and a drum kit");

  if (tr.type === "pub") {
    if (tr.isBar) add(loud || style === "pop" ? -3 : -10, "Bar rather than pub: louder, younger crowd, DJs");
    else add(5, "Traditional pub");
    if (tr.tradName && STYLE_IS_TRAD(style)) add(5, "Old-school name: often a good sign for a session pub");
    if (tr.realAle) add(5, "Real ale / craft drinkers: tend to like live music");
    if (tr.sports) add(style === "pop" ? -8 : -15, "Sports screens: match nights will drown you out");
  }
  if (tr.foodLed) add(-5, "Food-led: you'll need to start after the dinner rush");
  if (tr.nightclub) add(-20, "Club / DJ nights");
  if (tr.group === "hall") add(-3, "Room hire costs money: plan a small door sub");
  if (tr.garden) add(3, "Outdoor space for summer jams");
  if (tr.hasContact) add(3, "Contact details listed, so easy to follow up");
  if (tr.accessible) add(goal === "community" ? 5 : 2, "Wheelchair accessible");

  if (venue.distanceKm != null) {
    if (venue.distanceKm <= 1) add(5, "Walking distance");
    else if (venue.distanceKm > 5) add(-5, "A trek from you, so harder to show up every week");
  }
  if (goal === "budding" && tr.genreMatch) {
    reasons.push({ text: "Existing jam here? Offer a learners' slot before theirs instead of competing", good: true });
  }

  return { score: Math.max(0, Math.min(100, Math.round(score))), reasons, traits: tr };
}

function STYLE_IS_TRAD(style) {
  return styleOf(style).family === "trad";
}

export function rankVenues(venues, profile) {
  return venues
    .map((v) => ({ ...v, ...scoreVenue(v, profile) }))
    .sort((a, b) => b.score - a.score || (a.distanceKm ?? 0) - (b.distanceKm ?? 0));
}

// For venues entered by hand when the map has nothing (or the user already knows the place).
export function manualVenue({ name, type = "pub", notes = {} }) {
  const [k, v] = VENUE_TYPES[type]?.osm[0] || ["amenity", "pub"];
  const tags = { [k]: v.split("|")[0], name };
  if (notes.liveMusic) tags.live_music = "yes";
  if (notes.genre) tags.music = notes.genre;
  if (notes.food) tags.food = "yes";
  if (notes.sports) tags.television = "yes";
  if (notes.garden) tags.outdoor_seating = "yes";
  if (notes.realAle) tags.real_ale = "yes";
  if (notes.accessible) tags.wheelchair = "yes";
  return { id: `manual/${Date.now()}`, name, type, lat: null, lon: null, distanceKm: null, tags, manual: true };
}
