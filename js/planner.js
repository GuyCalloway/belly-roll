// Session formats, matching a format to a pub and a player, and building a set list.
import { TUNES, SONGS } from "./data/repertoire.js";

export const FORMATS = {
  slow: {
    noun: "slow session",
    name: "Slow session",
    tagline: "Learner-friendly: tunes at half speed, taught by ear.",
    duration: 120,
    start: "19:30",
    howItRuns: [
      "Pick 2–3 tunes for the night and post them in advance so people can practise.",
      "Teach each tune phrase by phrase by ear. Sheet music is fine as a crutch, but don't build the night around it.",
      "Play each tune slowly, then a little faster. Stop well before anyone gets lost.",
      "Finish by stringing the night's tunes into a set at a steady pace.",
    ],
    etiquette: "Nobody is ever 'too bad' for a slow session. Keep it warm and encouraging.",
    setSize: 2,
    sets: 6,
    songEvery: 0,
  },
  open: {
    noun: "weekly open session",
    name: "Open session",
    tagline: "The classic: anyone joins, sets of tunes go round the circle.",
    duration: 150,
    start: "21:00",
    howItRuns: [
      "Arrange chairs in a tight circle (or around two tables pushed together) away from the door and the speakers.",
      "Whoever starts a set leads it: usually 2–3 tunes of the same type, three times through each.",
      "Pass the lead around. Ask quieter players 'have you a tune?'",
      "Throw in a slow air or a song when the energy dips.",
    ],
    etiquette: "Listen more than you play when you don't know a tune. No backing-track volume: bodhrán and guitar stay gentle.",
    setSize: 3,
    sets: 10,
    songEvery: 4,
  },
  core: {
    noun: "weekly session",
    name: "Hosted session (core players)",
    tagline: "2–3 committed players anchor every week; others drop in.",
    duration: 150,
    start: "21:00",
    howItRuns: [
      "Recruit 2–3 solid players who promise to be there every week for the first two months. That's what the landlord is really paying for.",
      "The core starts on time even if nobody else turns up, and drives the tunes.",
      "Visitors are welcome to join any set and to lead one once they've settled in.",
      "Ask for drinks for the core (or a small fee) once it's established, not on day one.",
    ],
    etiquette: "The core's job is to make others sound good: steady tempo, well-known tunes, inviting nods.",
    setSize: 3,
    sets: 10,
    songEvery: 5,
  },
  song: {
    noun: "singaround",
    name: "Singaround",
    tagline: "Go round the circle: everyone sings, plays or passes.",
    duration: 120,
    start: "20:30",
    howItRuns: [
      "Go round the room in turn: each person sings, plays, recites or says 'pass'. No pressure.",
      "Favour songs with choruses so the room can join in.",
      "Ask for quiet for unaccompanied ballads, so a snug or back room is ideal.",
      "Finish with everyone on a closing song.",
    ],
    etiquette: "Don't sing someone else's 'party piece' when they're in the room. Hush for the verses and join in on the chorus.",
    setSize: 1,
    sets: 12,
    songEvery: 1,
  },
  mixed: {
    noun: "session of tunes and songs",
    name: "Tunes & songs",
    tagline: "Mostly tunes, with a song every few sets.",
    duration: 150,
    start: "20:30",
    howItRuns: [
      "Run it like an open session, then call for a song every 3 sets or so.",
      "Songs give the players a breather and draw in the non-musicians in the bar.",
      "Ask the bar staff to keep the background music off once you start.",
    ],
    etiquette: "When someone sings, the instruments go down. Join in on the chorus only.",
    setSize: 3,
    sets: 9,
    songEvery: 3,
  },
  garden: {
    noun: "summer afternoon session in the garden",
    name: "Summer garden session",
    tagline: "Afternoon tunes outdoors. A gentle way in with a new landlord.",
    duration: 150,
    start: "15:00",
    howItRuns: [
      "Pitch it as a one-off Sunday afternoon: low risk for the landlord.",
      "Outdoors you need bright, well-known tunes. Fiddles and boxes carry; guitars get lost.",
      "Have a wet-weather plan (a corner inside) agreed in advance.",
    ],
    etiquette: "Families and passers-by will stop and watch, so smile and chat between sets.",
    setSize: 3,
    sets: 9,
    songEvery: 4,
  },
};

// Score each format for this pub + player; returns best first, with reasons.
export function suggestFormats(traits = {}, profile = {}) {
  const level = profile.level || "intermediate";
  const focus = profile.focus || "tunes";
  const out = Object.entries(FORMATS).map(([id, f]) => {
    let s = 0;
    const why = [];
    const add = (pts, msg) => {
      s += pts;
      if (msg && pts > 0) why.push(msg);
    };
    switch (id) {
      case "slow":
        add(level === "beginner" ? 40 : level === "intermediate" ? 5 : -10, level === "beginner" && "Fits where you are as a player");
        add(traits.foodLed ? 10 : 0, "Early slot works around a food crowd");
        add(traits.tradMusic ? 10 : 0, "Can feed new players into the existing session");
        if (focus === "songs") s -= 20;
        break;
      case "open":
        add(level === "advanced" ? 25 : level === "intermediate" ? 25 : 0, "You can hold down a session");
        add(traits.liveMusic ? 10 : 0, "Pub is used to live music");
        add(traits.realAle ? 5 : 0, "Real-ale crowds like a proper session");
        if (focus === "songs") s -= 15;
        break;
      case "core":
        add(level === "advanced" ? 30 : level === "intermediate" ? 10 : -10, level !== "beginner" && "Guarantees the landlord a session every week");
        add(traits.liveMusic && !traits.tradMusic ? 10 : 0, "Landlord pays for music already, so a fee/drinks deal is realistic");
        add((profile.groupSize || 0) >= 3 ? 15 : 0, "You already have players to form a core");
        if (focus === "songs") s -= 15;
        break;
      case "song":
        add(focus === "songs" ? 40 : focus === "both" ? 10 : -10, focus !== "tunes" && "You want to sing");
        add(!traits.sports && !traits.isBar ? 10 : 0, "Quiet enough room for unaccompanied singing");
        add(traits.sports ? -15 : 0);
        break;
      case "mixed":
        add(focus === "both" ? 50 : focus === "songs" ? 15 : 5, "Mix of tunes and songs pulls in the whole bar");
        add(traits.foodLed || traits.isBar ? 5 : 0, "Songs keep non-musicians on side");
        if (level === "beginner") s -= 5;
        break;
      case "garden":
        add(traits.garden ? 20 : -30, traits.garden && "Pub has a beer garden");
        add(!traits.liveMusic ? 5 : 0, "Low-risk first step with a landlord who's never had music");
        break;
    }
    if (traits.sports) why.push("Avoid match nights: check the fixtures before picking a night");
    return { id, ...FORMATS[id], fit: s, why };
  });
  return out.sort((a, b) => b.fit - a.fit);
}

// ---- Night & timing -------------------------------------------------------

export function suggestNight(traits = {}, format = {}, preferred) {
  const notes = [];
  let day = preferred || (format.id === "garden" ? "Sunday" : "Tuesday");
  if (!preferred && format.id !== "garden") {
    notes.push("Monday–Wednesday are the quietest nights, and that's when a landlord most wants a reason for people to come in.");
  }
  if (["Friday", "Saturday"].includes(day)) {
    notes.push("Weekends are already busy, so landlords rarely need a session then and the noise is against you. Try a weekday first.");
  }
  let start = format.start || "21:00";
  if (traits.foodLed && format.id !== "garden" && format.id !== "slow") {
    start = "21:00";
    notes.push("Food-led pub: start at 9pm, after the dinner service.");
  }
  if (traits.sports) notes.push("Check the football/GAA/rugby fixtures and avoid those nights.");
  return { day, start, notes };
}

// ---- Set list -----------------------------------------------------------

function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffle(list, rand) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

const LEVEL_CAP = { beginner: 1, intermediate: 2, advanced: 3 };

// Keys that sit well next to each other on whistle/fiddle/box.
const KEY_FAMILY = { D: "D", Bm: "D", G: "G", Em: "G", A: "A", Am: "G" };
export function keysCompatible(a, b) {
  const fa = KEY_FAMILY[a];
  const fb = KEY_FAMILY[b];
  if (!fa || !fb) return false;
  if (fa === fb) return true;
  const pair = [fa, fb].sort().join();
  return pair === "D,G" || pair === "A,D"; // a fourth/fifth apart: an easy change mid-set
}

function traditionsFor(tradition) {
  if (tradition === "mixed") return ["irish", "scottish", "oldtime"];
  return [tradition || "irish"];
}

// Shape of the night: warm-up, build, breather, peak, finish.
function setPlan(format, tradition) {
  if (tradition === "oldtime") return Array(format.sets).fill("breakdown");
  if (tradition === "scottish" && format.id !== "song") {
    const scot = ["march", "jig", "reel", "jig", "strathspey", "reel", "march", "jig", "reel", "reel"];
    return format.id === "slow" ? ["march", "jig", "reel", "jig", "reel", "march"] : scot.slice(0, format.sets);
  }
  const arcs = {
    slow: ["polka", "jig", "reel", "polka", "jig", "reel"],
    open: ["jig", "reel", "polka", "jig", "hornpipe", "reel", "slip jig", "jig", "reel", "reel"],
    core: ["jig", "reel", "polka", "jig", "hornpipe", "reel", "slide", "jig", "reel", "reel"],
    mixed: ["jig", "reel", "polka", "jig", "reel", "hornpipe", "jig", "reel", "reel"],
    garden: ["polka", "jig", "reel", "slide", "jig", "march", "polka", "jig", "reel"],
    song: [],
  };
  const arc = arcs[format.id] || arcs.open;
  return arc.slice(0, format.sets);
}

// Returns [{kind:'tunes', type, tunes:[...]}, {kind:'song', song}, {kind:'air', tunes:[...]}]
export function buildSetList({ formatId = "open", level = "intermediate", tradition = "irish", seed = 1 } = {}) {
  const format = { id: formatId, ...FORMATS[formatId] };
  const rand = rng(seed);
  const cap = LEVEL_CAP[level] ?? 2;
  const trads = traditionsFor(tradition);
  // Tunes at the player's level first; one level up only as a "stretch" when the easy pool runs dry.
  const inTrad = TUNES.filter((t) => trads.includes(t.tradition));
  const pool = [
    ...shuffle(inTrad.filter((t) => t.level <= cap), rand),
    ...shuffle(inTrad.filter((t) => t.level === cap + 1), rand).map((t) => ({ ...t, stretch: true })),
  ];
  const songTrads = tradition === "mixed" ? ["irish", "scottish", "english", "oldtime"] : [...trads, "english"];
  const songs = shuffle(SONGS.filter((s) => songTrads.includes(s.tradition)), rand);
  const used = new Set();
  const take = (pred, allowStretch = false) => {
    const t = pool.find((x) => !used.has(x.name) && (allowStretch || !x.stretch) && pred(x));
    if (t) used.add(t.name);
    return t;
  };
  const takeSong = (pred) => {
    const s = songs.find((x) => !used.has("song:" + x.name) && !used.has(x.name) && pred(x));
    if (s) used.add("song:" + s.name).add(s.name);
    return s;
  };

  const out = [];

  if (formatId === "song") {
    const opener = takeSong((s) => s.role === "opener") || takeSong(() => true);
    if (opener) out.push({ kind: "song", song: opener });
    for (let i = 1; i < format.sets - 1; i++) {
      // every 4th slot, a tune for the instrumentalists
      if (i % 4 === 0) {
        const air = take((t) => ["air", "waltz", "march"].includes(t.type));
        if (air) { out.push({ kind: "air", tunes: [air] }); continue; }
      }
      const s = takeSong((x) => (i % 2 ? x.chorus : true) && x.role !== "closer") || takeSong((x) => x.role !== "closer");
      if (s) out.push({ kind: "song", song: s });
    }
    const closer = takeSong((s) => s.role === "closer") || takeSong(() => true);
    if (closer) out.push({ kind: "song", song: closer });
    return out;
  }

  const plan = setPlan(format, tradition);
  // With a small repertoire, play shorter sets rather than running out of tunes halfway through.
  const playable = pool.filter((t) => !["air", "waltz"].includes(t.type)).length;
  const size = tradition === "oldtime" ? 1 : Math.max(1, Math.min(format.setSize, Math.round(playable / plan.length)));
  plan.forEach((type, i) => {
    // fall back through related types if the pool runs dry (e.g. no Scottish hornpipes)
    const fallbacks = { hornpipe: ["reel"], "slip jig": ["jig"], slide: ["polka", "jig"], polka: ["jig"], march: ["jig"], strathspey: ["reel"] };
    const types = [type, ...(fallbacks[type] || []), "jig", "reel"];
    let first;
    let chosenType;
    for (const allowStretch of [false, true]) {
      for (const ty of types) {
        first = take((t) => t.type === ty, allowStretch);
        if (first) { chosenType = ty; break; }
      }
      if (first) break;
    }
    if (!first) return;
    const tunes = [first];
    while (tunes.length < size) {
      const prev = tunes[tunes.length - 1];
      const next = take((t) => t.type === chosenType && keysCompatible(prev.key, t.key) && t.key !== prev.key)
        || take((t) => t.type === chosenType);
      if (!next) break;
      tunes.push(next);
    }
    out.push({ kind: "tunes", type: chosenType, tunes });

    const n = i + 1;
    if (format.songEvery && n % format.songEvery === 0 && n < plan.length) {
      const song = takeSong((s) => s.role !== "closer");
      if (song) out.push({ kind: "song", song });
    }
    // a breather in the middle of longer nights
    if (format.sets >= 9 && n === Math.floor(plan.length / 2)) {
      const air = take((t) => ["air", "waltz"].includes(t.type));
      if (air) out.push({ kind: "air", tunes: [air] });
    }
  });

  if (format.songEvery) {
    const closer = takeSong((s) => s.role === "closer");
    if (closer) out.push({ kind: "song", song: closer, closing: true });
  }
  return out;
}

export function setListToText(list) {
  return list
    .map((item, i) => {
      const n = `${i + 1}.`;
      if (item.kind === "song") return `${n} Song: ${item.song.name}${item.song.chorus ? " (chorus)" : ""}`;
      const label = item.kind === "air" ? "Air/waltz" : typeLabel(item.type, item.tunes.length);
      return `${n} ${label}: ${item.tunes.map((t) => `${t.name} (${t.key}${t.stretch ? ", stretch" : ""})`).join(" / ")}`;
    })
    .join("\n");
}

export function typeLabel(type, count) {
  const plural = count > 1 ? (type.endsWith("ch") ? type + "es" : type + "s") : type;
  return capitalise(plural);
}

export function capitalise(s = "") {
  return s.charAt(0).toUpperCase() + s.slice(1);
}
