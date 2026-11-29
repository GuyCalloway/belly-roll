// Jam formats, matching a format to a venue + player + goal, suggesting a night, and building a set list.
import { TUNES, SONGS } from "./data/repertoire.js";
import { SONGBOOK } from "./data/songbook.js";
import { styleOf } from "./data/styles.js";

// family: "trad" (tune sets), "songs" (song-based) or "all".
export const FORMATS = {
  // ---- Traditional (tune-based) ----
  slow: {
    family: "trad", name: "Slow session", noun: "slow session",
    tagline: "Learner-friendly: tunes at half speed, taught by ear.",
    duration: 120, start: "19:30", amplified: false,
    pitchLine: "a relaxed learners' session where local musicians pick up {playing} at a gentle pace",
    howItRuns: [
      "Pick 2–3 tunes for the night and post them in advance so people can practise.",
      "Teach each tune phrase by phrase by ear. Sheet music is fine as a crutch, but don't build the night around it.",
      "Play each tune slowly, then a little faster. Stop well before anyone gets lost.",
      "Finish by stringing the night's tunes into a set at a steady pace.",
    ],
    etiquette: "Nobody is ever 'too bad' for a slow session. Keep it warm and encouraging.",
    setSize: 2, sets: 6, songEvery: 0, arc: "slow", easy: true,
  },
  open: {
    family: "trad", name: "Open session", noun: "weekly open session",
    tagline: "The classic: anyone joins, sets of tunes go round the circle.",
    duration: 150, start: "21:00", amplified: false,
    pitchLine: "an open session where local musicians sit in a circle playing {playing}",
    howItRuns: [
      "Arrange chairs in a tight circle (or around two tables pushed together) away from the door and the speakers.",
      "Whoever starts a set leads it: usually 2–3 tunes of the same type, three times through each.",
      "Pass the lead around. Ask quieter players 'have you a tune?'",
      "Throw in a slow air or a song when the energy dips.",
    ],
    etiquette: "Listen more than you play when you don't know a tune. Bodhrán and guitar stay gentle.",
    setSize: 3, sets: 10, songEvery: 4, arc: "open",
  },
  core: {
    family: "trad", name: "Pro session (core players)", noun: "weekly session",
    tagline: "2–3 strong players anchor every week, so the standard never drops.",
    duration: 150, start: "21:00", amplified: false,
    pitchLine: "a high-standard session anchored by strong local players, with others welcome to join in",
    howItRuns: [
      "Recruit 2–3 solid players who promise to be there every week for the first two months. That's what the venue is really paying for.",
      "The core starts on time even if nobody else turns up, and drives the tunes.",
      "Visitors are welcome to join any set and to lead one once they've settled in.",
      "Once it's established, agree a fee or bar tab for the core players.",
    ],
    etiquette: "The core's job is to make others sound good: steady tempo, well-known tunes, inviting nods.",
    setSize: 3, sets: 10, songEvery: 5, arc: "core",
  },
  song: {
    family: "trad", name: "Singaround", noun: "singaround",
    tagline: "Go round the circle: everyone sings, plays or passes.",
    duration: 120, start: "20:30", amplified: false, quiet: true,
    pitchLine: "a singaround where everyone takes a turn to sing or play {playing}",
    howItRuns: [
      "Go round the room in turn: each person sings, plays, recites or says 'pass'. No pressure.",
      "Favour songs with choruses so the room can join in.",
      "Ask for quiet for unaccompanied ballads, so a snug or back room is ideal.",
      "Finish with everyone on a closing song.",
    ],
    etiquette: "Don't sing someone else's 'party piece' when they're in the room. Hush for the verses and join in on the chorus.",
    setSize: 1, sets: 12, songEvery: 1, arc: "song",
  },
  mixed: {
    family: "trad", name: "Tunes & songs", noun: "session of tunes and songs",
    tagline: "Mostly tunes, with a song every few sets.",
    duration: 150, start: "20:30", amplified: false,
    pitchLine: "a session of {playing}, mixing tunes with a song every few sets",
    howItRuns: [
      "Run it like an open session, then call for a song every 3 sets or so.",
      "Songs give the players a breather and draw in the non-musicians in the room.",
      "Ask for the background music to be turned off once you start.",
    ],
    etiquette: "When someone sings, the instruments go down. Join in on the chorus only.",
    setSize: 3, sets: 9, songEvery: 3, arc: "mixed",
  },

  // ---- Song-based ----
  learners: {
    family: "songs", name: "Learners' jam", noun: "learners' jam",
    tagline: "Easy songs, chords on screen, nobody gets left behind.",
    duration: 120, start: "19:30", amplified: false, easy: true,
    pitchLine: "a friendly learners' jam where budding musicians play {playing} together with chords shared on a screen or printout",
    howItRuns: [
      "Share a chord sheet for every song (a printed songbook, a tablet on a stand, or a projector).",
      "Pick songs with 3–4 chords. Call the key and the chords out loud before you start.",
      "The leader counts in, strums clearly and keeps a steady, slower tempo.",
      "Offer a 10-minute 'chord of the week' or strumming tip at the start.",
    ],
    etiquette: "Celebrate first-timers. Players who know a song well play quieter, not louder.",
    count: 10,
  },
  songcircle: {
    family: "songs", name: "Song circle", noun: "song circle",
    tagline: "Round the room: everyone picks a song, everyone plays along.",
    duration: 150, start: "20:00", amplified: false, quiet: true,
    pitchLine: "a song circle where local musicians take turns choosing {playing} and everyone plays along",
    howItRuns: [
      "Sit in a circle. Going round, each person picks a song (or passes), calls the key and leads it.",
      "Everyone else strums or plays along quietly. Chord sheets on phones are fine.",
      "Keep each song to one go-through, with no 10-minute epics.",
      "If the circle gets big, split into two or go round faster.",
    ],
    etiquette: "The person who picked the song leads it, and the rest support. Solos only when the leader nods at you.",
    count: 14,
  },
  singalong: {
    family: "songs", name: "Acoustic singalong", noun: "acoustic singalong",
    tagline: "A few players lead crowd favourites, and the whole room sings.",
    duration: 150, start: "20:30", amplified: false,
    pitchLine: "an acoustic singalong where local musicians lead {playing} and the whole room joins in",
    howItRuns: [
      "Two or three confident players lead from the front. Anyone else with an instrument joins in.",
      "Put lyrics where the room can see them: printed sheets on tables or a screen.",
      "Choose songs with big choruses that everybody knows. Save the obscure gems for later.",
      "Build the energy across the night and finish on the biggest singalong you have.",
    ],
    etiquette: "It's about the room, not the players. Keep it in keys people can sing, and keep it moving.",
    count: 14,
  },
  openmic: {
    family: "songs", name: "Open mic", noun: "open mic night",
    tagline: "Sign-up sheet, a small PA, 2–3 songs each.",
    duration: 180, start: "20:00", amplified: true,
    pitchLine: "an open mic night where local performers take turns playing {playing}, 2–3 songs each",
    howItRuns: [
      "Put out a sign-up sheet 30 minutes before the start. Give everyone 2–3 songs or 10 minutes.",
      "The host opens with a couple of songs, introduces each act and keeps it to time.",
      "Bring a small PA with two mics and a DI box, and keep the volume conversational.",
      "Have back-pocket songs ready to fill any gaps.",
    ],
    etiquette: "Listen to every act as you'd want to be listened to. No talking over performers near the stage.",
    count: 6,
  },
  bandjam: {
    family: "songs", name: "House-band jam", noun: "jam night with a house band",
    tagline: "A house band opens, then local players sign up to sit in.",
    duration: 180, start: "20:00", amplified: true,
    pitchLine: "a jam night where a house band plays {playing} and local musicians sign up to sit in",
    howItRuns: [
      "The house band (drums, bass, guitar, and keys if you can) plays a 30–40 minute opening set.",
      "Players sign up by instrument. The band leader builds line-ups and swaps people every 2–3 songs.",
      "The band leader calls every tune with its key and feel, e.g. 'shuffle in A', and counts it in.",
      "The house kit, bass amp and PA stay on stage, so players bring only guitars, harps and sticks.",
    ],
    etiquette: "Volume down, ears open. Take one solo, then pass it on. Bring your own lead and be ready when called.",
    count: 14,
  },
  acoustic: {
    family: "songs", name: "Acoustic circle", noun: "acoustic jam",
    tagline: "Front-porch style: unplugged, rotating leads and solos.",
    duration: 150, start: "20:00", amplified: false,
    pitchLine: "an unplugged jam where local musicians sit in a circle trading songs and solos in {playing}",
    howItRuns: [
      "Acoustic instruments only: guitars, harmonica, mandolin, fiddle, cajón, upright bass.",
      "Take turns calling a song. The caller sings it and points to whoever takes the next solo.",
      "Keep arrangements simple: verse, chorus, solo, verse, chorus.",
    ],
    etiquette: "Play soft enough to hear the singer. Back off when you don't know the changes.",
    count: 12,
  },

  // ---- Any style ----
  workshop: {
    family: "all", name: "Workshop + jam", noun: "workshop and jam",
    tagline: "An hour's teaching, then a jam using what you learned.",
    duration: 150, start: "19:00", amplified: false, easy: true,
    pitchLine: "a weekly workshop and jam: an hour learning {playing}, then a relaxed jam putting it into practice",
    howItRuns: [
      "Hour one: teach one or two tunes or songs, plus a technique (strumming pattern, ornament, blues scale…).",
      "Break for tea or a drink and a chat.",
      "Hour two: a jam that includes the night's material plus a few easy favourites.",
      "Share notes, chords or recordings afterwards so people can practise.",
    ],
    etiquette: "Teach to the slowest learner in the room. More confident players help their neighbours.",
    setSize: 2, sets: 6, songEvery: 0, arc: "slow", count: 10, easy: true,
  },
  family: {
    family: "all", name: "Family afternoon jam", noun: "family afternoon jam",
    tagline: "Daytime, all ages, shakers for the kids.",
    duration: 120, start: "14:00", amplified: false, easy: true,
    pitchLine: "an all-ages afternoon jam of {playing}, where families, kids and learners play and sing together",
    howItRuns: [
      "A weekend afternoon slot: 2 hours, finished before tea time.",
      "Bring a box of shakers, tambourines and egg shakers so kids and non-players can join in.",
      "Pick short, bright songs and tunes with choruses or simple repeats.",
      "Leave 10 minutes for 'instrument petting': let kids try a fiddle, a guitar or a drum.",
    ],
    etiquette: "Make it safe and welcoming: children stay with their parents, and keep it short and fun.",
    setSize: 2, sets: 6, songEvery: 2, arc: "family", count: 12, easy: true,
  },
  garden: {
    family: "all", name: "Summer garden jam", noun: "summer afternoon jam outdoors",
    tagline: "Afternoon music outdoors. A gentle way in with a new venue.",
    duration: 150, start: "15:00", amplified: false,
    pitchLine: "a relaxed Sunday-afternoon jam outdoors, playing {playing}",
    howItRuns: [
      "Pitch it as a one-off Sunday afternoon: low risk for the venue.",
      "Outdoors you need bright, well-known material. Fiddles, boxes and voices carry; quiet guitars get lost.",
      "Agree a wet-weather plan (a corner inside) in advance.",
    ],
    etiquette: "Families and passers-by will stop and watch, so smile and chat between songs.",
    setSize: 3, sets: 9, songEvery: 4, arc: "garden", count: 12,
  },
};

export function formatsForStyle(style) {
  const family = styleOf(style).family;
  return Object.keys(FORMATS).filter((id) => FORMATS[id].family === family || FORMATS[id].family === "all");
}

// Score every format that suits the style; returns best first, with reasons.
export function suggestFormats(traits = {}, profile = {}) {
  const level = profile.level || "intermediate";
  const goal = profile.goal || "community";
  const focus = profile.focus || "both";
  const style = profile.style || "irish";
  const styleLabel = styleOf(style).label;
  const group = traits.group || "pub";
  const crew = Number(profile.groupSize) || 0;
  const quiet = !traits.sports && !traits.isBar;
  const loud = ["blues", "rock", "jazz"].includes(style);

  const out = formatsForStyle(style).map((id) => {
    let s = 0;
    const why = [];
    const add = (pts, msg) => {
      s += pts;
      if (msg && pts > 0) why.push(msg);
    };
    const g = (budding, pro, community) => ({ budding, pro, community })[goal];

    switch (id) {
      case "slow":
      case "learners":
        add(g(40, -20, 10), goal === "budding" ? "Built for budding musicians" : "Brings new players into the community");
        add(level === "beginner" ? 15 : 0, "Fits where you are as a player");
        add(["hall", "library", "cafe", "arts"].includes(group) ? 5 : 0, "Low-pressure room for learners");
        add(traits.genreMatch ? 10 : 0, "Can feed new players into the existing jam");
        if (focus === "songs" && id === "slow") s -= 20;
        break;
      case "open":
        add(g(-5, 15, 20), goal === "community" ? "Anyone can join in" : "A proper session for good players");
        add(level !== "beginner" ? 15 : 0, "You can hold down a session");
        add(traits.liveMusic ? 10 : 0, "Venue is used to live music");
        add(group === "pub" ? 10 : 0, "A pub is the classic home for it");
        add(traits.realAle ? 5 : 0);
        if (focus === "songs") s -= 15;
        break;
      case "core":
        add(g(-15, 40, 5), "Reliable core players keep the standard high every week");
        add(level === "advanced" ? 15 : level === "intermediate" ? 5 : -10);
        add(crew >= 3 ? 15 : 0, "You already have players to form a core");
        add(traits.liveMusic ? 5 : 0, "They already pay for music, so a fee or bar tab is realistic");
        if (focus === "songs") s -= 15;
        break;
      case "song":
        add(focus === "songs" ? 40 : focus === "both" ? 10 : -10, "You want to sing");
        add(g(0, 0, 15), "Everyone can join in on choruses");
        add(quiet ? 10 : -15, "Quiet enough for unaccompanied singing");
        break;
      case "mixed":
        add(focus === "both" ? 45 : focus === "songs" ? 15 : 5, "Tunes and songs pull in everyone");
        add(g(0, 0, 10));
        add(traits.foodLed || traits.isBar ? 5 : 0, "Songs keep non-musicians on side");
        break;
      case "songcircle":
        add(g(15, 0, 20), goal === "budding" ? "Everyone plays along, so nobody is in the spotlight for long" : "Everyone gets a turn");
        add(quiet ? 10 : 0, "Quiet enough to hear each other");
        add(["folk", "country", "anything", "pop"].includes(style) ? 10 : style === "jazz" || style === "rock" ? -15 : 0, `Song circles suit ${styleLabel.toLowerCase()}`);
        if (focus === "tunes") s -= 10;
        break;
      case "singalong":
        add(style === "pop" ? 20 : ["folk", "anything", "country"].includes(style) ? 10 : style === "jazz" ? -10 : 0, `${styleLabel} works brilliantly as a singalong`);
        add(g(5, -5, 20), "Non-players can join in by singing");
        add(traits.foodLed || traits.sports || group === "pub" ? 5 : 0, "A lively room suits a singalong");
        add(focus !== "tunes" ? 10 : -10);
        add(level !== "beginner" ? 5 : 0);
        break;
      case "openmic":
        add(g(5, 10, 10), goal === "pro" ? "Showcases the best local talent" : "Gives anyone a stage");
        add(traits.liveMusic ? 15 : 0, "Venue is already set up for live music");
        add(level === "advanced" ? 10 : 0, "You can host and fill the gaps");
        add(crew < 3 ? 5 : 0, "Doesn't need a band: performers come to you");
        add(group === "library" ? -15 : 0);
        break;
      case "bandjam":
        add(loud ? 25 : ["country", "anything"].includes(style) ? 10 : -5, `${styleLabel} jams usually run with a house band`);
        add(crew >= 3 ? 20 : -15, "You've enough players for a house band");
        add(g(-5, 15, 5), "A house band keeps the standard high");
        add(traits.liveMusic ? 10 : 0, "Venue already has space for bands");
        add(group === "library" ? -60 : group === "cafe" ? -30 : 0);
        add(traits.foodLed ? -10 : 0);
        break;
      case "acoustic":
        add(["blues", "country", "folk", "anything"].includes(style) ? 15 : 0, `Front-porch style suits ${styleLabel.toLowerCase()}`);
        add(crew < 3 ? 10 : 0, "No drummer or PA needed");
        add(quiet ? 5 : 0);
        add(g(10, 0, 10), "Easy to join with just an acoustic instrument");
        add(level === "beginner" ? 5 : 0);
        break;
      case "workshop":
        add(g(30, -10, 10), "Teaching first means nobody gets left behind");
        add(level === "advanced" ? 15 : level === "intermediate" ? 5 : -15, "You can teach");
        add(["hall", "arts", "library"].includes(group) ? 10 : 0, "A bookable room suits a class");
        break;
      case "family":
        add(g(10, -20, 30), "Brings in families and all ages");
        add(["cafe", "library", "hall"].includes(group) ? 15 : group === "pub" ? -10 : 0, "Daytime, alcohol-free space suits families");
        add(focus !== "tunes" ? 5 : 0);
        break;
      case "garden":
        add(traits.garden ? 20 : -40, "Venue has outdoor space");
        add(!traits.liveMusic ? 5 : 0, "Low-risk first step with a venue that's never had music");
        add(g(0, 0, 5));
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
  const group = traits.group || "pub";
  let day = preferred || "Tuesday";
  let start = format.start || "20:30";

  if (format.id === "garden") {
    day = preferred || "Sunday";
  } else if (format.id === "family") {
    day = preferred || "Saturday";
    notes.push("Weekend afternoons suit families; avoid school-run and nap times.");
  } else if (!preferred) {
    if (group === "pub" || group === "cafe") {
      notes.push("Monday–Wednesday are the quietest nights, and that's when a venue most wants a reason for people to come in.");
    } else if (group === "hall") {
      day = "Wednesday";
      notes.push("Halls book by the term. Ask which weeknights are free and book a block of 6–10 weeks.");
    } else if (group === "library") {
      day = "Thursday";
      notes.push("Libraries close early. Ask whether they host late-opening events, or go for a Saturday morning.");
    }
  }

  if (group === "pub" && ["Friday", "Saturday"].includes(day) && format.id !== "family") {
    notes.push("Weekends are already busy, so pubs rarely need a jam then and the noise is against you. Try a weekday first.");
  }
  if (traits.foodLed && !["garden", "slow", "learners", "workshop", "family"].includes(format.id)) {
    start = "21:00";
    notes.push("Food-led venue: start at 9pm, after the dinner service.");
  }
  if (group === "cafe" && format.id !== "family" && format.id !== "garden") {
    start = start > "19:30" ? "19:00" : start;
    notes.push("Cafés usually close early, so agree a later closing for the night, or run it on a weekend morning.");
  }
  if (group === "library" && format.id !== "family") {
    start = "18:00";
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

// The difficulty ceiling: the player's level, pulled down for learner formats and goals.
export function levelCap({ level = "intermediate", goal = "community", formatId } = {}) {
  let cap = LEVEL_CAP[level] ?? 2;
  if (goal === "budding" || FORMATS[formatId]?.easy) cap = 1;
  else if (goal === "community") cap = Math.min(cap, 2);
  return cap;
}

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

function traditionsFor(style) {
  if (style === "mixed") return ["irish", "scottish", "oldtime"];
  return [style || "irish"];
}

// Shape of the night: warm-up, build, breather, peak, finish.
function setPlan(format, style) {
  if (style === "oldtime") return Array(format.sets).fill("breakdown");
  if (style === "scottish" && format.arc !== "song") {
    const scot = ["march", "jig", "reel", "jig", "strathspey", "reel", "march", "jig", "reel", "reel"];
    return format.arc === "slow" || format.arc === "family" ? ["march", "jig", "reel", "jig", "reel", "march"] : scot.slice(0, format.sets);
  }
  const arcs = {
    slow: ["polka", "jig", "reel", "polka", "jig", "reel"],
    family: ["polka", "jig", "polka", "slide", "jig", "reel"],
    open: ["jig", "reel", "polka", "jig", "hornpipe", "reel", "slip jig", "jig", "reel", "reel"],
    core: ["jig", "reel", "polka", "jig", "hornpipe", "reel", "slide", "jig", "reel", "reel"],
    mixed: ["jig", "reel", "polka", "jig", "reel", "hornpipe", "jig", "reel", "reel"],
    garden: ["polka", "jig", "reel", "slide", "jig", "march", "polka", "jig", "reel"],
  };
  return (arcs[format.arc] || arcs.open).slice(0, format.sets);
}

// custom: the player's own additions, [{kind:'tune'|'song', name, key, type?, artist?, style}]
export function buildSetList({ formatId = "open", level = "intermediate", goal = "community", style = "irish", seed = 1, custom = [] } = {}) {
  const format = { id: formatId, ...FORMATS[formatId] };
  const rand = rng(seed);
  const cap = levelCap({ level, goal, formatId });
  const mine = custom.filter((c) => c.style === style || c.style === "any");
  if (styleOf(style).family === "songs") return buildSongList(format, style, cap, rand, mine, goal);
  return buildTradList(format, style, cap, rand, mine);
}

function buildTradList(format, style, cap, rand, mine) {
  const trads = traditionsFor(style);
  // Tunes at the player's level first; one level up only as a "stretch" when the easy pool runs dry.
  const myTunes = mine.filter((c) => c.kind === "tune").map((c) => ({ level: 1, tradition: trads[0], type: "jig", key: "", ...c, custom: true }));
  const inTrad = [...TUNES.filter((t) => trads.includes(t.tradition)), ...myTunes];
  const pool = [
    ...shuffle(inTrad.filter((t) => t.level <= cap), rand),
    ...shuffle(inTrad.filter((t) => t.level === cap + 1), rand).map((t) => ({ ...t, stretch: true })),
  ];
  const songTrads = style === "mixed" ? ["irish", "scottish", "english", "oldtime"] : [...trads, "english"];
  const mySongs = mine.filter((c) => c.kind === "song").map((c) => ({ role: "chorus", chorus: false, ...c, custom: true }));
  const songs = shuffle([...SONGS.filter((s) => songTrads.includes(s.tradition)), ...mySongs], rand);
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

  if (format.arc === "song") {
    const opener = takeSong((s) => s.role === "opener") || takeSong(() => true);
    if (opener) out.push({ kind: "song", song: opener });
    for (let i = 1; i < format.sets - 1; i++) {
      // every 4th slot, a tune for the instrumentalists
      if (i % 4 === 0) {
        const air = take((t) => ["air", "waltz", "march"].includes(t.type), true);
        if (air) { out.push({ kind: "air", tunes: [air] }); continue; }
      }
      const s = takeSong((x) => (i % 2 ? x.chorus : true) && x.role !== "closer") || takeSong((x) => x.role !== "closer");
      if (s) out.push({ kind: "song", song: s });
    }
    const closer = takeSong((s) => s.role === "closer") || takeSong(() => true);
    if (closer) out.push({ kind: "song", song: closer, closing: true });
    return out;
  }

  const plan = setPlan(format, style);
  // With a small repertoire, play shorter sets rather than running out of tunes halfway through.
  const playable = pool.filter((t) => !["air", "waltz"].includes(t.type)).length;
  const size = style === "oldtime" ? 1 : Math.max(1, Math.min(format.setSize, Math.round(playable / plan.length)));
  const fallbacks = { hornpipe: ["reel"], "slip jig": ["jig"], slide: ["polka", "jig"], polka: ["jig"], march: ["jig"], strathspey: ["reel"] };
  plan.forEach((type, i) => {
    // fall back through related types if the pool runs dry (e.g. no Scottish hornpipes)
    const types = [type, ...(fallbacks[type] || []), "jig", "reel", "breakdown"];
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

function sectionLabel(formatId, i, n) {
  if (i === n - 1) return formatId === "openmic" ? "Host closes" : "Closer";
  switch (formatId) {
    case "bandjam": return i < 4 ? "House band" : "Open jam";
    case "openmic": return i === 0 ? "Host opens" : "Fill-in";
    case "workshop": return i < 2 ? "Teach" : "Jam";
    default: return i === 0 ? "Opener" : null;
  }
}

function buildSongList(format, style, cap, rand, mine, goal) {
  // "Anything goes" still needs songs that suit the format: no jazz instrumentals at a family singalong.
  const ANY_MIX = {
    bandjam: ["blues", "rock"],
    acoustic: ["folk", "blues", "country"],
    openmic: ["folk", "pop", "blues", "rock", "country"],
  };
  const mix = ANY_MIX[format.id] || ["folk", "pop", "country", "rock"];
  const inStyle = SONGBOOK.filter((s) => (style === "anything" ? s.styles.some((x) => mix.includes(x)) : s.styles.includes(style)));
  const primary = (s) => style === "anything" || s.styles[0] === style;
  const myOwn = mine.map((c) => ({ level: 1, role: "chorus", chorus: false, artist: "", key: "", styles: [style], ...c, custom: true }));
  // The player's own songs go first: they asked for them.
  const pool = [
    ...shuffle(myOwn, rand),
    ...shuffle(inStyle.filter((s) => s.level <= cap), rand),
    ...shuffle(inStyle.filter((s) => s.level === cap + 1), rand).map((s) => ({ ...s, stretch: true })),
  ];
  const n = format.count || 12;
  const used = new Set();
  const take = (...preds) => {
    for (const pred of preds) {
      const s = pool.find((x) => !used.has(x.name) && pred(x));
      if (s) { used.add(s.name); return s; }
    }
    return null;
  };
  const easy = (s) => !s.stretch;
  const wantsChorus = ["singalong", "family", "learners", "garden"].includes(format.id) || goal === "community";
  const allowInstrumental = ["bandjam", "acoustic", "openmic"].includes(format.id) || style === "jazz" || goal === "pro";

  const opener = take((s) => easy(s) && primary(s) && s.role === "opener", (s) => easy(s) && s.role === "opener", (s) => easy(s) && s.chorus, easy, () => true);
  const closerOk = (s) => s.role === "closer" && (!wantsChorus || s.chorus);
  const closer = take((s) => easy(s) && primary(s) && closerOk(s), (s) => easy(s) && closerOk(s), (s) => easy(s) && s.chorus && s.role !== "instrumental", easy, () => true);
  const middle = [];
  let prev = opener;
  for (let i = 0; i < n - 2; i++) {
    const fits = (s) =>
      s.role !== "opener" && s.role !== "closer" &&
      (!prev || s.key !== prev.key) &&
      (!prev || !s.feel || s.feel !== prev.feel) &&
      !(prev?.role === "ballad" && s.role === "ballad") &&
      (allowInstrumental || s.role !== "instrumental");
    const pref = (s) => (wantsChorus ? s.chorus || s.custom : true);
    const s = take(
      (x) => easy(x) && fits(x) && pref(x),
      (x) => easy(x) && fits(x),
      (x) => easy(x) && (allowInstrumental || x.role !== "instrumental"),
      (x) => fits(x),
      () => true,
    );
    if (!s) break;
    middle.push(s);
    prev = s;
  }
  const songs = [opener, ...middle, closer].filter(Boolean);
  return songs.map((song, i) => ({ kind: "song", song, label: sectionLabel(format.id, i, songs.length), closing: i === songs.length - 1 }));
}

export function setListToText(list) {
  return list
    .map((item, i) => {
      const n = `${i + 1}.`;
      if (item.kind === "song") {
        const s = item.song;
        const bits = [s.artist, s.key && `in ${s.key}`, s.feel, s.stretch && "stretch"].filter(Boolean).join(", ");
        return `${n} ${item.label ? item.label + ": " : ""}${s.name}${bits ? ` (${bits})` : ""}`;
      }
      const label = item.kind === "air" ? "Air/waltz" : typeLabel(item.type, item.tunes.length);
      return `${n} ${label}: ${item.tunes.map((t) => `${t.name} (${[t.key, t.stretch && "stretch"].filter(Boolean).join(", ")})`).join(" / ")}`;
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
