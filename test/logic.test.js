import { test } from "node:test";
import assert from "node:assert/strict";
import { parseOverpass, rankPubs, scorePub, findPubs, geocode, haversineKm, manualPub } from "../js/pubs.js";
import { suggestFormats, buildSetList, suggestNight, keysCompatible, FORMATS, setListToText } from "../js/planner.js";
import { approachPlan, inPersonScript, messageDraft, posterBlurb, addMinutes, fmtTime } from "../js/pitch.js";

const origin = { lat: 52.843, lon: -8.983 };
const overpass = {
  elements: [
    { type: "node", id: 1, lat: 52.844, lon: -8.982, tags: { amenity: "pub", name: "Cruise's Bar", live_music: "yes", music: "irish;folk", real_ale: "yes", phone: "+353 65 000" } },
    { type: "way", id: 2, center: { lat: 52.845, lon: -8.99 }, tags: { amenity: "bar", name: "Club Neon", music: "dj", television: "yes" } },
    { type: "node", id: 3, lat: 52.85, lon: -8.97, tags: { amenity: "pub", name: "The Old Ground Inn", food: "yes", beer_garden: "yes" } },
    { type: "node", id: 4, lat: 52.85, lon: -8.97, tags: { amenity: "pub" } }, // unnamed: dropped
    { type: "node", id: 5, lat: 52.8441, lon: -8.9821, tags: { amenity: "pub", name: "Cruise's Bar" } }, // duplicate
  ],
};

test("parseOverpass keeps named pubs, dedupes, handles way centers", () => {
  const pubs = parseOverpass(overpass, origin);
  assert.deepEqual(pubs.map((p) => p.name), ["Cruise's Bar", "Club Neon", "The Old Ground Inn"]);
  assert.ok(pubs[1].lat === 52.845);
  assert.ok(pubs[0].distanceKm < 0.2);
});

test("haversine is sane", () => {
  const km = haversineKm(53.3498, -6.2603, 53.2707, -9.0568); // Dublin -> Galway
  assert.ok(km > 180 && km < 195, km);
});

test("rankPubs puts the trad pub first and the DJ bar last", () => {
  const ranked = rankPubs(parseOverpass(overpass, origin), { level: "intermediate" });
  assert.equal(ranked[0].name, "Cruise's Bar");
  assert.equal(ranked.at(-1).name, "Club Neon");
  assert.ok(ranked[0].score > 70 && ranked.at(-1).score < 30);
  ranked.forEach((p) => assert.ok(p.score >= 0 && p.score <= 100));
});

test("findPubs and geocode work against mocked fetch", async () => {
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
  const pubs = await findPubs({ ...o, radiusKm: 2 }, fakeFetch);
  assert.equal(pubs.length, 3);
  assert.match(sentBody, /around:2000,52.843,-8.983/);
});

test("geocode reports no results and HTTP errors", async () => {
  await assert.rejects(geocode("zzz", async () => ({ ok: true, json: async () => [] })), /Couldn't find/);
  await assert.rejects(findPubs(origin, async () => ({ ok: false, status: 429 })), /429/);
});

test("formats: beginners get a slow session, singers a singaround, gardens a garden session", () => {
  const plain = scorePub(manualPub({ name: "X" })).traits;
  assert.equal(suggestFormats(plain, { level: "beginner", focus: "tunes" })[0].id, "slow");
  assert.equal(suggestFormats(plain, { level: "intermediate", focus: "songs" })[0].id, "song");
  assert.equal(suggestFormats(plain, { level: "intermediate", focus: "both" })[0].id, "mixed");
  const tradPub = scorePub({ name: "T", tags: { amenity: "pub", live_music: "yes", music: "folk", real_ale: "yes" } }).traits;
  assert.equal(suggestFormats(tradPub, { level: "advanced", focus: "both" })[0].id, "mixed");
  assert.equal(suggestFormats(plain, { level: "advanced", focus: "tunes", groupSize: 4 })[0].id, "core");
  const garden = scorePub(manualPub({ name: "G", notes: { garden: true } })).traits;
  assert.ok(suggestFormats(garden, {}).findIndex((f) => f.id === "garden") < suggestFormats(plain, {}).findIndex((f) => f.id === "garden"));
});

test("set lists respect level, tradition and have no repeats", () => {
  for (const tradition of ["irish", "scottish", "oldtime", "mixed"]) {
    for (const level of ["beginner", "intermediate", "advanced"]) {
      for (const formatId of Object.keys(FORMATS)) {
        for (let seed = 1; seed <= 5; seed++) {
          const list = buildSetList({ formatId, level, tradition, seed });
          assert.ok(list.length > 0, `${formatId}/${tradition}/${level} empty`);
          const names = list.flatMap((i) => (i.kind === "song" ? ["song:" + i.song.name] : i.tunes.map((t) => t.name)));
          assert.equal(new Set(names).size, names.length, `repeat in ${formatId}/${tradition}/${level}`);
          const cap = { beginner: 1, intermediate: 2, advanced: 3 }[level];
          list.filter((i) => i.kind !== "song").forEach((i) => i.tunes.forEach((t) => assert.ok(t.level <= cap || (t.stretch && t.level === cap + 1))));
          // a tune doesn't also turn up as a song
          const tuneNames = new Set(list.filter((i) => i.kind !== "song").flatMap((i) => i.tunes.map((t) => t.name)));
          list.filter((i) => i.kind === "song").forEach((i) => assert.ok(!tuneNames.has(i.song.name), i.song.name));
          if (formatId !== "song") assert.ok(list.filter((i) => i.kind === "tunes").length >= Math.min(FORMATS[formatId].sets, 6), `${formatId}/${tradition}/${level} too short`);
          if (tradition !== "mixed") {
            list.filter((i) => i.kind !== "song").forEach((i) => i.tunes.forEach((t) => assert.equal(t.tradition, tradition)));
          }
        }
      }
    }
  }
});

test("set list is deterministic per seed, and sets are single-type", () => {
  const a = buildSetList({ formatId: "open", level: "advanced", tradition: "irish", seed: 42 });
  const b = buildSetList({ formatId: "open", level: "advanced", tradition: "irish", seed: 42 });
  assert.deepEqual(a, b);
  a.filter((i) => i.kind === "tunes").forEach((i) => i.tunes.forEach((t) => assert.equal(t.type, i.type)));
  assert.ok(a.some((i) => i.kind === "song"), "open session includes a song");
  assert.match(setListToText(a), /^1\. /);
  const singaround = buildSetList({ formatId: "song", tradition: "irish", seed: 3 });
  assert.equal(singaround.at(-1).song.role, "closer");
});

test("old-time plays one tune at a time", () => {
  buildSetList({ formatId: "open", tradition: "oldtime", level: "advanced", seed: 7 })
    .filter((i) => i.kind === "tunes")
    .forEach((i) => assert.equal(i.tunes.length, 1));
});

test("tune type labels pluralise properly", async () => {
  const { typeLabel } = await import("../js/planner.js");
  assert.equal(typeLabel("march", 2), "Marches");
  assert.equal(typeLabel("slip jig", 3), "Slip jigs");
  assert.equal(typeLabel("reel", 1), "Reel");
});

test("key compatibility", () => {
  assert.ok(keysCompatible("D", "G"));
  assert.ok(keysCompatible("G", "Em"));
  assert.ok(keysCompatible("A", "D"));
  assert.ok(!keysCompatible("A", "G"));
});

test("night suggestion steers away from weekends and food service", () => {
  const n = suggestNight({ foodLed: true, sports: true }, { id: "open", start: "20:30" }, "Saturday");
  assert.equal(n.start, "21:00");
  assert.ok(n.notes.some((x) => /Weekends/.test(x)));
  assert.ok(n.notes.some((x) => /fixtures/.test(x)));
  assert.equal(suggestNight({}, { id: "garden", start: "15:00" }).day, "Sunday");
});

test("pitch texts include the pub, night and time", () => {
  const pub = { name: "Cruise's Bar" };
  const format = { id: "open", ...FORMATS.open };
  const night = { day: "Tuesday", start: "21:00" };
  const profile = { name: "Aoife", instrument: "accordion", tradition: "irish" };
  const ctx = { pub, format, night, profile, traits: { sports: true, tradMusic: true } };
  const script = inPersonScript(ctx);
  assert.match(script, /I'm Aoife\. I play an accordion/);
  assert.match(inPersonScript({ ...ctx, contactName: "Mary" }), /^Hi Mary, I'm Aoife/);
  assert.match(inPersonScript({ ...ctx, format: { id: "mixed", ...FORMATS.mixed } }), /suit a session of tunes and songs/);
  assert.match(script, /Irish trad musicians/);
  assert.match(script, /Tuesdays from 9pm/);
  const msg = messageDraft({ ...ctx, contactName: "Mary" });
  assert.match(msg, /^Subject: .*Tuesdays/);
  assert.match(msg, /Hi Mary,/);
  assert.match(msg, /a local accordion player\./);
  assert.match(msg, /9pm to around 11:30pm/);
  assert.match(posterBlurb(ctx), /IRISH TRAD SESSION/);
  const plan = approachPlan(ctx);
  assert.equal(plan.steps.length, 6);
  assert.ok(plan.tips.some((t) => /match nights/.test(t)));
  assert.ok(plan.tips.some((t) => /already a session/.test(t)));
});

test("time helpers", () => {
  assert.equal(addMinutes("23:00", 150), "01:30");
  assert.equal(fmtTime("15:00"), "3pm");
  assert.equal(fmtTime("00:30"), "12:30am");
  assert.equal(fmtTime("19:30"), "7:30pm");
});
