import { test } from "node:test";
import assert from "node:assert/strict";
import { parseOverpass, rankVenues, scoreVenue, findVenues, geocode, haversineKm, manualVenue, classifyVenue, buildOverpassQuery, VENUE_TYPES } from "../js/venues.js";
import { suggestFormats, buildSetList, suggestNight, keysCompatible, FORMATS, setListToText, formatsForStyle, typeLabel, levelCap } from "../js/planner.js";
import { approachPlan, inPersonScript, messageDraft, posterBlurb, addMinutes, fmtTime } from "../js/pitch.js";
import { STYLES, GOALS } from "../js/data/styles.js";
import { SONGBOOK } from "../js/data/songbook.js";

const origin = { lat: 52.843, lon: -8.983 };
const overpass = {
  elements: [
    { type: "node", id: 1, lat: 52.844, lon: -8.982, tags: { amenity: "pub", name: "Cruise's Bar", live_music: "yes", music: "irish;folk", real_ale: "yes", phone: "+353 65 000" } },
    { type: "way", id: 2, center: { lat: 52.845, lon: -8.99 }, tags: { amenity: "bar", name: "Club Neon", music: "dj", television: "yes" } },
    { type: "node", id: 3, lat: 52.85, lon: -8.97, tags: { amenity: "pub", name: "The Old Ground Inn", food: "yes", beer_garden: "yes" } },
    { type: "node", id: 4, lat: 52.85, lon: -8.97, tags: { amenity: "pub" } }, // unnamed: dropped
    { type: "node", id: 5, lat: 52.8441, lon: -8.9821, tags: { amenity: "pub", name: "Cruise's Bar" } }, // duplicate
    { type: "way", id: 6, center: { lat: 52.846, lon: -8.985 }, tags: { amenity: "community_centre", name: "Ennis Community Hall", wheelchair: "yes" } },
    { type: "node", id: 7, lat: 52.847, lon: -8.986, tags: { leisure: "fitness_centre", name: "FlexGym" } },
    { type: "node", id: 8, lat: 52.848, lon: -8.987, tags: { amenity: "library", name: "Clare Library" } },
    { type: "node", id: 9, lat: 52.849, lon: -8.988, tags: { amenity: "cafe", name: "Bean There" } },
    { type: "node", id: 10, lat: 52.841, lon: -8.981, tags: { amenity: "arts_centre", name: "Glór", live_music: "yes" } },
  ],
};

test("parseOverpass keeps named venues, dedupes, handles way centers and classifies types", () => {
  const v = parseOverpass(overpass, origin);
  assert.deepEqual(v.map((x) => x.name), ["Cruise's Bar", "Club Neon", "The Old Ground Inn", "Ennis Community Hall", "FlexGym", "Clare Library", "Bean There", "Glór"]);
  assert.deepEqual(v.map((x) => x.type), ["pub", "pub", "pub", "community", "gym", "library", "cafe", "arts"]);
  assert.ok(v[0].distanceKm < 0.2);
});

test("classifyVenue and the Overpass query cover every venue type", () => {
  assert.equal(classifyVenue({ leisure: "sports_centre" }), "gym");
  assert.equal(classifyVenue({ amenity: "place_of_worship" }), "church");
  assert.equal(classifyVenue({ amenity: "music_school" }), "arts");
  const q = buildOverpassQuery(1, 2, 3000, ["community", "gym"]);
  assert.match(q, /community_centre/);
  assert.match(q, /fitness_centre/);
  assert.doesNotMatch(q, /"pub/);
  for (const id of Object.keys(VENUE_TYPES)) assert.match(buildOverpassQuery(1, 2, 1000, [id]), /nwr\[/);
});

test("haversine is sane", () => {
  const km = haversineKm(53.3498, -6.2603, 53.2707, -9.0568); // Dublin -> Galway
  assert.ok(km > 180 && km < 195, km);
});

test("pro trad session: the trad pub wins, the DJ bar loses", () => {
  const ranked = rankVenues(parseOverpass(overpass, origin), { style: "irish", goal: "pro" });
  assert.equal(ranked[0].name, "Cruise's Bar");
  assert.equal(ranked.at(-1).name, "Club Neon");
  ranked.forEach((p) => assert.ok(p.score >= 0 && p.score <= 100));
});

test("budding and community goals favour community spaces over pubs", () => {
  const venues = parseOverpass(overpass, origin).filter((v) => v.name !== "Cruise's Bar");
  const budding = rankVenues(venues, { style: "folk", goal: "budding" });
  const pro = rankVenues(venues, { style: "folk", goal: "pro" });
  const pos = (list, name) => list.findIndex((v) => v.name === name);
  assert.ok(pos(budding, "Ennis Community Hall") < pos(budding, "The Old Ground Inn"));
  assert.ok(pos(budding, "Ennis Community Hall") < pos(pro, "Ennis Community Hall"));
  const community = rankVenues(venues, { style: "pop", goal: "community" });
  assert.equal(community[0].name, "Ennis Community Hall");
});

test("loud styles are steered away from libraries and cafés, towards halls", () => {
  const lib = manualVenue({ name: "L", type: "library" });
  const hall = manualVenue({ name: "H", type: "gym" });
  assert.ok(scoreVenue(lib, { style: "rock" }).score < scoreVenue(lib, { style: "folk" }).score);
  assert.ok(scoreVenue(hall, { style: "rock" }).score > scoreVenue(hall, { style: "folk" }).score);
});

test("genre matching follows the chosen style", () => {
  const bluesPub = { name: "B", type: "pub", tags: { amenity: "pub", music: "blues", live_music: "yes" } };
  assert.ok(scoreVenue(bluesPub, { style: "blues" }).score > scoreVenue(bluesPub, { style: "irish" }).score);
  assert.ok(scoreVenue(bluesPub, { style: "blues" }).reasons.some((r) => /blues music/.test(r.text)));
});

test("findVenues and geocode work against mocked fetch", async () => {
  let sentBody = "";
  const fakeFetch = async (url, opts) => {
    if (url.includes("overpass")) {
      sentBody = decodeURIComponent(opts.body);
      return { ok: true, json: async () => overpass };
    }
    return { ok: true, json: async () => [{ lat: "52.843", lon: "-8.983", display_name: "Ennis, Clare, Ireland" }] };
  };
  const o = await geocode("Ennis", fakeFetch);
  assert.equal(o.lat, 52.843);
  const v = await findVenues({ ...o, radiusKm: 2, types: ["pub", "community"] }, fakeFetch);
  assert.equal(v.length, 8);
  assert.match(sentBody, /around:2000,52.843,-8.983/);
  await assert.rejects(findVenues({ ...o, types: [] }, fakeFetch), /at least one/);
});

test("geocode reports no results and HTTP errors", async () => {
  await assert.rejects(geocode("zzz", async () => ({ ok: true, json: async () => [] })), /Couldn't find/);
  await assert.rejects(findVenues(origin, async () => ({ ok: false, status: 429 })), /429/);
});

test("formats are filtered by style family", () => {
  assert.ok(formatsForStyle("irish").includes("slow"));
  assert.ok(!formatsForStyle("irish").includes("bandjam"));
  assert.ok(formatsForStyle("blues").includes("bandjam"));
  assert.ok(!formatsForStyle("blues").includes("slow"));
  for (const s of Object.keys(STYLES)) assert.ok(formatsForStyle(s).includes("workshop"));
});

test("format suggestions follow goal, style, crew and venue", () => {
  const pub = scoreVenue(manualVenue({ name: "X" })).traits;
  const hall = scoreVenue(manualVenue({ name: "H", type: "community" })).traits;
  const lib = scoreVenue(manualVenue({ name: "L", type: "library" })).traits;
  const top = (traits, profile) => suggestFormats(traits, profile)[0].id;
  assert.equal(top(pub, { style: "irish", goal: "budding", level: "beginner", focus: "tunes" }), "slow");
  assert.equal(top(pub, { style: "irish", goal: "pro", level: "advanced", focus: "tunes", groupSize: 4 }), "core");
  assert.equal(top(pub, { style: "irish", goal: "community", focus: "songs" }), "song");
  assert.equal(top(pub, { style: "blues", goal: "pro", level: "advanced", groupSize: 4 }), "bandjam");
  assert.equal(top(pub, { style: "pop", goal: "community", focus: "songs" }), "singalong");
  assert.equal(top(hall, { style: "folk", goal: "budding", level: "beginner" }), "learners");
  assert.equal(top(lib, { style: "folk", goal: "community" }), "family");
  assert.notEqual(top(lib, { style: "rock", goal: "pro", groupSize: 4 }), "bandjam");
  const garden = scoreVenue(manualVenue({ name: "G", notes: { garden: true } })).traits;
  const gi = (t) => suggestFormats(t, {}).findIndex((f) => f.id === "garden");
  assert.ok(gi(garden) < gi(pub));
});

test("level cap follows goal and format", () => {
  assert.equal(levelCap({ level: "advanced", goal: "pro", formatId: "open" }), 3);
  assert.equal(levelCap({ level: "advanced", goal: "community", formatId: "open" }), 2);
  assert.equal(levelCap({ level: "advanced", goal: "budding", formatId: "open" }), 1);
  assert.equal(levelCap({ level: "advanced", goal: "pro", formatId: "workshop" }), 1);
});

test("set lists for every style/format/goal: non-empty, no repeats, within level (+stretch), in style", () => {
  for (const style of Object.keys(STYLES)) {
    for (const formatId of formatsForStyle(style)) {
      for (const goal of Object.keys(GOALS)) {
        for (const level of ["beginner", "intermediate", "advanced"]) {
          for (let seed = 1; seed <= 3; seed++) {
            const list = buildSetList({ formatId, level, goal, style, seed });
            const tag = `${style}/${formatId}/${goal}/${level}`;
            assert.ok(list.length >= 4, `${tag} too short (${list.length})`);
            const cap = levelCap({ level, goal, formatId });
            const names = [];
            for (const item of list) {
              if (item.kind === "song") {
                names.push(item.song.name);
                if (item.song.styles && style !== "anything") assert.ok(item.song.styles.includes(style), `${tag}: ${item.song.name} wrong style`);
                if (item.song.level) assert.ok(item.song.level <= cap || (item.song.stretch && item.song.level === cap + 1), `${tag}: ${item.song.name} too hard`);
              } else {
                for (const t of item.tunes) {
                  names.push(t.name);
                  assert.ok(t.level <= cap || (t.stretch && t.level === cap + 1), `${tag}: ${t.name} too hard`);
                  if (style !== "mixed") assert.equal(t.tradition, style);
                }
              }
            }
            assert.equal(new Set(names).size, names.length, `repeat in ${tag}`);
          }
        }
      }
    }
  }
});

test("song lists: opener first, closer last, no back-to-back keys where avoidable", () => {
  const list = buildSetList({ formatId: "singalong", style: "pop", goal: "community", level: "intermediate", seed: 9 });
  assert.equal(list.length, FORMATS.singalong.count);
  assert.equal(list[0].song.role, "opener");
  assert.equal(list.at(-1).song.role, "closer");
  const clashes = list.slice(1).filter((x, i) => x.song.key === list[i].song.key).length;
  assert.ok(clashes <= 2, `too many key clashes: ${clashes}`);
  const band = buildSetList({ formatId: "bandjam", style: "blues", goal: "pro", level: "advanced", seed: 2 });
  assert.equal(band[0].label, "House band");
  assert.ok(band.some((x) => x.label === "Open jam"));
  assert.match(setListToText(band), /^1\. House band: /);
});

test("custom songs and tunes join the pool for their style", () => {
  const custom = [
    { kind: "song", name: "Our Town Song", key: "G", style: "folk" },
    { kind: "tune", name: "Granny's Jig", key: "D", type: "jig", style: "irish" },
  ];
  const seen = (style, formatId, name) => [1, 2, 3, 4, 5, 6, 7, 8].some((seed) =>
    setListToText(buildSetList({ formatId, style, goal: "community", seed, custom })).includes(name));
  assert.ok(seen("folk", "songcircle", "Our Town Song"));
  assert.ok(seen("irish", "open", "Granny's Jig"));
  assert.ok(!seen("pop", "singalong", "Our Town Song"));
});

test("every songbook entry is well-formed", () => {
  const styleIds = new Set(Object.keys(STYLES));
  for (const s of SONGBOOK) {
    assert.ok(s.name && s.artist && s.key, s.name);
    assert.ok([1, 2, 3].includes(s.level), s.name);
    assert.ok(s.styles.length && s.styles.every((x) => styleIds.has(x)), s.name);
  }
  const names = SONGBOOK.map((s) => s.name);
  assert.equal(new Set(names).size, names.length, "duplicate songbook entries");
});

test("old-time plays one tune at a time; labels pluralise", () => {
  buildSetList({ formatId: "open", style: "oldtime", level: "advanced", goal: "pro", seed: 7 })
    .filter((i) => i.kind === "tunes")
    .forEach((i) => assert.equal(i.tunes.length, 1));
  assert.equal(typeLabel("march", 2), "Marches");
  assert.equal(typeLabel("slip jig", 3), "Slip jigs");
});

test("key compatibility", () => {
  assert.ok(keysCompatible("D", "G"));
  assert.ok(keysCompatible("G", "Em"));
  assert.ok(keysCompatible("A", "D"));
  assert.ok(!keysCompatible("A", "G"));
});

test("night suggestion adapts to venue and format", () => {
  const n = suggestNight({ group: "pub", foodLed: true, sports: true }, FORMATS.open, "Saturday");
  assert.equal(n.start, "21:00");
  assert.ok(n.notes.some((x) => /Weekends/.test(x)));
  assert.ok(n.notes.some((x) => /fixtures/.test(x)));
  assert.equal(suggestNight({}, { id: "garden", ...FORMATS.garden }).day, "Sunday");
  assert.equal(suggestNight({ group: "hall" }, { id: "family", ...FORMATS.family }).day, "Saturday");
  assert.ok(suggestNight({ group: "hall" }, { id: "songcircle", ...FORMATS.songcircle }).notes.some((x) => /term/.test(x)));
  assert.equal(suggestNight({ group: "library" }, { id: "learners", ...FORMATS.learners }).start, "18:00");
  assert.ok(suggestNight({ group: "hall" }, FORMATS.open, "Saturday").notes.every((x) => !/Weekends/.test(x)));
});

test("pub pitch: trad, pro", () => {
  const venue = { name: "Cruise's Bar", type: "pub" };
  const format = { id: "core", ...FORMATS.core };
  const night = { day: "Tuesday", start: "21:00" };
  const profile = { name: "Aoife", instrument: "accordion", style: "irish", goal: "pro" };
  const ctx = { venue, format, night, profile, traits: { group: "pub", sports: true, genreMatch: true } };
  const script = inPersonScript({ ...ctx, contactName: "Mary" });
  assert.match(script, /^Hi Mary, I'm Aoife\. I play an accordion/);
  assert.match(script, /Irish trad musicians/);
  assert.match(script, /Tuesdays from 9pm/);
  assert.match(script, /no fee, no free drinks/);
  const msg = messageDraft(ctx);
  assert.match(msg, /^Subject: A regular weekly session at Cruise's Bar\?/);
  assert.match(msg, /a local accordion player\./);
  assert.match(msg, /9pm to around 11:30pm/);
  assert.match(posterBlurb(ctx), /IRISH TRAD SESSION/);
  const plan = approachPlan(ctx);
  assert.equal(plan.steps[0].title, "Go in as a customer");
  assert.ok(plan.tips.some((t) => /match nights/.test(t)));
  assert.ok(plan.tips.some((t) => /video/.test(t)));
});

test("hall pitch: folk, budding, gym", () => {
  const venue = { name: "FlexGym", type: "gym" };
  const format = { id: "learners", ...FORMATS.learners };
  const night = { day: "Wednesday", start: "19:30" };
  const profile = { name: "Sam", instrument: "ukulele", style: "folk", goal: "budding" };
  const ctx = { venue, format, night, profile, traits: { group: "hall" } };
  const plan = approachPlan(ctx);
  assert.equal(plan.steps[0].title, "Ask about room hire");
  assert.ok(plan.steps.some((s) => /weights room/.test(s.detail)));
  assert.ok(plan.steps.some((s) => /safeguarding/.test(s.detail)));
  assert.ok(plan.legal.some((l) => /TheMusicLicence/.test(l)));
  assert.ok(plan.legal.some((l) => /liability/.test(l)));
  const script = inPersonScript(ctx);
  assert.match(script, /^Hi, I'm looking to book a room/);
  assert.match(script, /I play a ukulele/);
  assert.match(script, /community-group rate/);
  assert.match(script, /folk songs and acoustic covers/);
  assert.match(posterBlurb(ctx), /£3–5 on the door/);
  assert.match(posterBlurb(ctx), /Beginners and learners especially welcome/);
});

test("amplified formats change the promises", () => {
  const ctx = { venue: { name: "Glór", type: "arts" }, format: { id: "bandjam", ...FORMATS.bandjam }, night: { day: "Thursday", start: "20:00" }, profile: { style: "blues", goal: "pro" }, traits: { group: "arts" } };
  const msg = messageDraft(ctx);
  assert.match(msg, /Small PA/);
  assert.doesNotMatch(msg, /All acoustic/);
  assert.ok(approachPlan(ctx).tips.some((t) => /own gear/.test(t)));
  assert.match(posterBlurb(ctx), /BLUES JAM/);
});

test("time helpers", () => {
  assert.equal(addMinutes("23:00", 150), "01:30");
  assert.equal(fmtTime("15:00"), "3pm");
  assert.equal(fmtTime("00:30"), "12:30am");
  assert.equal(fmtTime("19:30"), "7:30pm");
});
