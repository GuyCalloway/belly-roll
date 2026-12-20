# Belly Roll

A web app for musicians who want to **start a jam in their community**, in any style and at any kind of venue. It finds venues near you, ranks them for your style and goal, suggests a format and set list, and gives you a plan and script for approaching the venue.

## Experiment: body-drum rhythm game

[`drum/`](drum/) holds a prototype and feasibility write-up for a highway rhythm game that you play by drumming on your body. The phone mic tells chest thumps, thigh slaps, claps and snaps apart. Open <http://localhost:8080/drum/> after `npm start`. See [drum/README.md](drum/README.md) for the findings.

## Who it's for

Pick the jam's **goal** and everything adapts to it:

| Goal | What changes |
|---|---|
| **Budding musicians** | Community spaces rank higher, plus learner formats (slow session, learners' jam, workshop + jam), easier songs, early starts, and safeguarding and newcomer tips |
| **Pro local session** | Pubs with live music and arts centres rank higher, plus core-player and house-band formats, the full difficulty range, and advice on fees and door splits |
| **Community** | Community centres, libraries and cafés rank higher, plus singalongs and family afternoon jams, chorus songs and accessibility |

## Styles

Traditional (Irish, Scottish, old-time, trad mix) or song-based (folk & acoustic, pop covers, blues, rock & indie, jazz, country & bluegrass, anything goes). Traditional styles build sets of tunes (jigs, reels and so on, in compatible keys). Song-based styles build a running order of songs with artist, key and feel, avoiding back-to-back keys and feels.

## Venues

The search covers pubs and bars, cafés, community centres and halls, gyms and sports halls, libraries, arts centres and music schools, and church and parish halls, all from OpenStreetMap. Each venue gets a 0–100 score with reasons. The score takes in venue type × goal, any existing music matching your style, loud styles vs. quiet spaces, sports screens, food service, accessibility and distance. You can also add a venue by hand.

## The four steps

1. **You:** name, instrument, goal, style, level, instrumental vs. songs, players you can count on, preferred night.
2. **Venues:** search a town or use your location, and choose which kinds of venue to include.
3. **Format & set list:** every format suited to your style, best fit first, any of them pickable.
   - **Each format comes with:** how it runs, etiquette and gear needs.
   - **Edit the timing:** night, start time and length.
   - **Edit the set list:** remove items, move them up, shuffle, or add your own songs and tunes. Anything you add is saved for next time.
   - **Look-up links:** tunes go to thesession.org, songs to a chord search.
4. **Approach:** a step-by-step plan for the venue type:
   - **Pub:** go in as a customer, find who decides, pitch at a quiet time.
   - **Hall or gym:** room hire, check the room's acoustics, insurance and safeguarding, a door sub.
   - **Café, library or arts centre:** each has its own plan.

   You also get:
   - tips tailored to the venue, goal and format;
   - licensing pointers (Live Music Act, music licences for covers, public liability);
   - an in-person script, an email and a poster, filled in with your details.

   Save plans on your device or print them.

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

The tests cover:
- venue parsing and classification, and the Overpass query for each venue type;
- scoring by goal and style, and format choice across goals, styles, crew size and venues;
- set lists for every style × format × goal × level (no repeats, level caps, style membership), and custom songs;
- night suggestions;
- the pub, hall and amplified-format pitches.

## Layout

```
index.html              UI shell (4 steps)
css/styles.css          styles, light/dark
js/app.js               DOM wiring, map (Leaflet), editing, saved plans
js/venues.js            venue types, Overpass/Nominatim, traits & scoring
js/planner.js           formats, night suggestion, set-list builders
js/pitch.js             approach plan, tips, licensing, script, email, poster
js/data/styles.js       styles and goals: add a style here
js/data/repertoire.js   traditional tunes & songs
js/data/songbook.js     song-based repertoire (title, artist, key, level, styles, feel)
test/logic.test.js      unit tests
```

## Notes

- Venue data © OpenStreetMap contributors. Tags like `live_music` are patchy, so treat scores as a starting point and visit in person.
- Nominatim and Overpass are free public services with fair-use limits.
- The repertoire lists titles only. Keys are common jam keys, not necessarily the recorded key.
- Licensing notes are pointers, not legal advice. Rules vary by country and council.
