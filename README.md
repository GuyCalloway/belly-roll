# Belly Roll

A small web app for a musician who wants to **start a trad session**. It finds pubs near you, ranks them for how likely they are to welcome a session, suggests a format and a set list, and gives you a plan and script for approaching the landlord.

## How it works

1. **You:** your instrument, level, tradition (Irish, Scottish, old-time or mixed), tunes vs. songs, how many players you can count on, and your preferred night.
2. **Pubs:** search a town or use your location. Pubs and bars come from OpenStreetMap (Overpass API). Each one gets a 0–100 suitability score with reasons:
   - **Raises the score:** already hosts live or folk music, real ale, a traditional pub, walking distance.
   - **Lowers the score:** sports screens, DJ/club nights, a bar rather than a pub, food-led (start after dinner).
   - **Pub not on the map?** Add it by hand.
3. **Format & tunes:** ranked formats (slow session, open session, hosted core session, singaround, tunes & songs, summer garden session). Each comes with how to run it, etiquette, and a suggested night and start time. You also get a set list shaped like a real night: warm-up, build, slow air, peak and closing song.
   - **Tunes:** grouped by type in compatible keys and filtered to your level. Tunes one level up are marked *stretch* when the easy repertoire runs out.
   - **Look-up:** each tune links to a search on thesession.org.
   - **New tunes:** reshuffles the list.
4. **Approach:** a six-step plan from "go in as a customer" to "review after 4 weeks", plus:
   - an in-person script, an email draft and a poster blurb, all filled in with your details;
   - tips tailored to the pub (match nights, food service, an existing session);
   - licensing pointers.

   You can save plans on your device (localStorage) or print them.

## Run it

It's a static site with no build step. ES modules need to be served over HTTP:

```sh
npm start            # python3 -m http.server 8080
# open http://localhost:8080
```

## Test

```sh
npm test             # node --test, no dependencies
```

The tests cover OSM parsing and dedupe, pub scoring, the format rules, set-list constraints across every format, tradition and level (no repeats, level caps, single-type sets), and the pitch text. Network calls are tested with a mocked `fetch`.

## Layout

```
index.html            UI shell (4 steps)
css/styles.css        styles, light/dark
js/app.js             DOM wiring, map (Leaflet), saved plans
js/pubs.js            Overpass/Nominatim, pub traits & scoring
js/planner.js         formats, night suggestion, set-list builder
js/pitch.js           approach plan, script, email, poster
js/data/repertoire.js tunes & songs (title, type, key, level, tradition)
test/logic.test.js    unit tests
```

## Notes

- Pub data © OpenStreetMap contributors. Coverage of tags like `live_music` varies, so treat the score as a starting point and visit the pub in person.
- Nominatim and Overpass are free public services with fair-use limits. For heavy use, point `js/pubs.js` at your own instance.
- The repertoire is a starter list of well-known session tunes and songs (titles only). Add your own to `js/data/repertoire.js`.
