# Belly Roll

A rhythm game you play by drumming on your own body. Notes scroll down lanes and you hit them in time. Each lane is a sound you make: a chest thump, a thigh slap, a clap or a snap. The phone's microphone works out *when* you hit and *which* sound you made, so you need no controller and no screen taps.

## Play

```sh
npm start            # python3 -m http.server 8080
# open http://localhost:8080
```

ES modules and the mic need HTTP. A phone allows mic access only over HTTPS, so use GitHub Pages or a tunnel to play on one.

1. **Pick a mode:** 🎧 headphones (best), 🔈 phone speaker, or 🔇 no music.
2. **Teach it your sounds:** record 6 hits each of 2–4 sounds. The self-test shows whether they're told apart.
3. **Calibrate:** clap along to 16 clicks (or flashes). In speaker mode, also run the speaker check.
4. **Play:** a choir sings and you're the drummer. Four songs, from *Heartbeat* (2 sounds, 76 BPM) to *Juba Shuffle* (4 sounds, 104 BPM).

Everything stays on the device: no audio is recorded or uploaded. Your trained sounds and settings are saved in the browser.

## Test

```sh
npm test             # node --test, no dependencies
```

The tests cover onset timing, the classifier, charts, judging and calibration, using synthetic hits from `test/synth-hits.js`.

## Status

This is a prototype built to check the idea is feasible. It looks feasible: timing from a phone mic is solved by calibration, and 2–3 body sounds can be told apart when each player trains on their own sounds. The real design constraint is **the game's own music leaking into the mic**, so there are three play modes. Whether *real* chest, thigh and clap sounds separate as cleanly as the synthetic ones hasn't been tested yet; see [Risks](#risks-and-open-questions) and [Next steps](#suggested-next-steps).

## How it works

```
mic ─► AudioWorklet (raw samples + audio-clock frame)
     ─► onset detector  ── when?   (≈1 ms precision)
     ─► 21 ms window → 12 timbre features
     ─► k-NN on the player's own recorded examples ── which sound?
     ─► judge: (hit time − calibrated offset) vs note time ── perfect / good / ok / wrong sound / miss
```

- **Mic processing is turned off:** `echoCancellation`, `noiseSuppression` and `autoGainControl` are all false. Voice processing squashes percussive attacks and adds delay.
- **Onset detection** (`js/detect.js`) runs two energy signals at once: plain, which catches low thumps, and pre-emphasized, which catches a clap landing on a thump's tail. Each signal has a floor that rises slowly and falls slowly. A hit needs to be well above the floor *and* rise sharply. The exact onset is found by walking back from the peak.
- **Features** describe timbre and ignore loudness: the spectral shape across 7 bands, centroid, rolloff, flatness, zero-crossing rate, and how fast the hit decays.
- **Classifier:** k-nearest-neighbour on standardized features. Training takes 6 hits per sound, about 30 seconds. A leave-one-out self-test tells the player straight away whether their sounds are distinct enough ("Slap heard as Thump 2×"). Learning from a few examples suits this problem: people's bodies, clothes, phones and rooms all differ, and research on drum transcription finds that adapting from about 5 examples works (see sources).
- **Timing:** hit times are stamped on the same audio clock the music is scheduled on. A clap-along calibration measures the round trip: output → ear → hand → mic. After each song, the median early or late error is offered as a one-tap offset fix.

## What I measured

All of these use **synthetic** hits (filtered noise and decaying sines standing in for thump, slap, clap and snap), at 48 kHz. They show that the pipeline works. They do not show that real bodies separate this well.

| Test | Result |
|---|---|
| Onset timing error, quiet room, 8ths and 16ths at 120 BPM | max **0.7–1.4 ms**, 0 missed, 0 extra (3 seeds, ~70 hits each) |
| 4-sound classification, 6 training hits each, held-out hits | **93–100 %** |
| Steady noise at −40 dBFS, or very soft hits | 0 false hits |
| Backing music under the hits (bass pulse every beat): −30 dB / −20 dB / −12 dB | recall 99 % / 89 % / 70 %; extra hits 0 at every level |
| **Headphone backing** (drums, bass, click) played through a speaker into the mic | **~4 false hits a second**: unplayable |
| Early speaker backing (sine chords swelling on the beat), same test | 0–3 false hits a song after the count-in |
| **Choir backing**, all four songs, music louder than the hits | **0 false hits** after the count-in |
| Hits over the choir (Juba Shuffle, 133 notes), choir peak −24 / −18 / −12 / −6 dBFS | recall 99 % / 98 % / 86 % / 68 %; right sound 99 % / 96 % / 87 % / 88 %; extra hits 0 |

These rows are the key finding, and they shaped the design. Drums and clicks in the backing are heard as hits, so **the backing is a choir with no attacks, and the player is the whole rhythm section**. It is safe through the speaker as long as the volume is moderate.

## The choir

The backing is a synthesized choir singing each song's harmony. There are no drums, clicks or sound effects: your body drumming is the beat.

- **Five parts** (bass, tenor, alto, mezzo, soprano), each sung by three "singers" with slight detuning and their own vibrato, which gives an ensemble sound rather than a synth pad.
- **Vowels:** a soft glottal-style waveform through formant filters for *mm*, *oo*, *oh* and *ah*. The count-in is hummed, verses sit on *oo* and *oh*, and the fill bar of each phrase opens to *ah*.
- **Harmony** (`js/harmony.js`): each song has its own progression with extended chords, such as a gospel turnaround in D (Dmaj9, Bm7, Gmaj7, A7sus4–A7), an Aeolian song with a Phrygian half-cadence, an Eb gospel tune, and a D Dorian vamp. A voice-leading search moves each part as little as possible, keeps the chord's colour tones (3rds, 7ths, 9ths), avoids semitone rubs and keeps the parts in order.
- **No attacks:** chords change by legato glides, with singers slightly out of sync. Phrases swell and fall over seconds, and a 3-second hall reverb smooths everything. That is why the mic doesn't hear it as hits.

Calibration still uses short clicks, because it needs sharp sounds to time against. They play only during calibration.

## Three ways to play

| Mode | Backing | Calibration | Trade-off |
|---|---|---|---|
| 🎧 **Headphones** | The choir, with a visual count-in | Clap along to clicks | Best experience: nothing leaks into the mic. Bluetooth adds ~150–300 ms, which calibration absorbs, but some devices drift. |
| 🔈 **Phone speaker** | The same choir, with a visual count-in | Clap along, plus a **speaker check**: test blips measure speaker→mic delay without a human, then a few seconds of choir counts false hits and raises sensitivity if needed | Works anywhere. Keep the volume moderate, because a loud choir masks soft hits. |
| 🔇 **No music** | Silent, visual only | Clap with on-screen flashes | Most reliable detection. Less fun, but good for practice and quiet places. |

Speaker mode also has an optional **browser echo cancellation** switch. In theory it removes the game's audio from the mic. In practice it is built for voice and may soften hits and add delay, so it's off by default and worth testing per device.

How the backing got here: an early triangle-wave pad caused 9–18 false hits a song. Close chord tones whose harmonics *beat* made fast amplitude dips and swells that looked like attacks. A detector noise floor that falls slowly, instead of diving into each dip, fixed most of it. The choir's many detuned voices and reverb smooth out what was left.

## Risks and open questions

1. **Do real body sounds separate?** Chest, belly and thigh are all dull thuds. Phone mics roll off below ~100 Hz, where a chest thump has most of its energy, and clothing muffles everything. My guess: thump vs. clap vs. snap is easy, while thump vs. slap depends on the player. The in-app self-test will show this quickly. Testing could also show that the default lanes should be *low thud / clap / snap*.
2. **Latency on real phones.** Android round-trip latency varies a lot by model. Android has no API to read it, and figures from 40 ms to 200+ ms are reported for the web. Calibration handles a constant delay. Jitter (variation from hit to hit) would hurt more and needs measuring. A native app (Oboe/AAudio on Android, AVAudioEngine on iOS) is the fallback if the web is too slow.
3. **Phones that process the mic anyway.** Some devices apply their own gain control or noise suppression even when asked not to. The mic info line shows what the browser reports, but this needs checking per device.
4. **Other people and rooms.** Other people clapping, or a TV, all register as hits. The game logs them as "extra hits" but doesn't penalize them. A practice room is assumed.
5. **Bodies.** Slapping your chest or thighs for a 3-minute song gets sore. Keep charts sparse at first, encourage gentle hits (the detector is sensitive), and offer clap/snap-only song sets.
6. **Music rights.** This prototype synthesizes its own backing. A real product needs original or licensed songs. Charts can be generated from patterns (as here) or authored.

## Prior art

- **Clap or Slap** has a mic-based Clap Mode that detects claps and shouts ([Product Hunt](https://www.producthunt.com/products/clap-or-slap/reviews)).
- A **rhythm-learning app for kids** on the Microsoft Store gives real-time feedback from a real drum, body percussion or clapping ([listing](https://apps.microsoft.com/detail/9plbj3prtb56?hl=en-US)).
- **Clapper** is a clapping rhythm game that uses the iPad *camera*, not the mic, and tells five clap types apart ([Pocket Gamer](https://www.pocketgamer.com/clapper-a-rhythm-and-clap-game/clapper-a-unique-rhythm-game-that-doesnt-require-you-to-touch-the-screen-is-out-/)).
- **Steve Reich's Clapping Music** is a clapping-pattern rhythm game ([App Store](https://apps.apple.com/us/app/steve-reichs-clapping-music/id946487211)).

I found nothing that combines a highway game, the mic, and *several* body sounds classified per player. That gap is the pitch.

Research that backs the approach:

- **Few-shot drum classification:** Fraunhofer researchers showed new drum classes can be learned from a few examples at test time, running in real time ([paper](https://publica.fraunhofer.de/handle/publica/477872)). A prototypical-network drum transcriber adapts from about 5 examples ([arXiv 2008.02791](https://arxiv.org/pdf/2008.02791)).
- **k-NN on short windows:** Krzyzaniak & Paine classify hand-drum strokes in real time from 50 ms of contact-mic audio with k-NN ([NIME 2015](https://zenodo.org/records/1179112/files/nime2015_147.pdf)).
- **Body percussion:** a real-time guitar body-percussion recognizer, where low latency is a core constraint ([ISMIR 2023](https://archives.ismir.net/ismir2023/paper/000013.pdf)).
- **Latency:** Android's audio latency guide ([developer.android.com](https://developer.android.com/ndk/guides/audio/audio-latency)), and Mozilla on getting raw, fastest input by turning processing off ([bug 1375466](https://bugzilla.mozilla.org/show_bug.cgi?id=1375466)). A Godot rhythm-game developer fixed 165 ms of mobile delay with a user offset ([forum](https://forum.godotengine.org/t/rhythm-game-has-a-165-ms-delay-running-on-mobile/133858)).

## Suggested next steps

1. **Real-world test (1–2 days):** host on HTTPS. Have 5–10 people on a mix of iPhones and Androids train 3–4 sounds and play two songs in each mode. Record the self-test accuracy, the calibration offset and its spread, wrong-sound rate, and false hits.
2. **Pick the default lanes** from that data. Consider letting players invent their own sounds (any 2–4 distinct noises), since training is per player anyway.
3. **If classification is borderline:** add more features (MFCCs, attack time) or a small on-device CNN. With consent, collect a body-percussion dataset.
4. **If latency jitter is bad on the web:** prototype the detector natively. The algorithm ports directly.
5. **Game design:** songs, difficulty curve, practice mode with the guide sound, sharing scores, and a body-percussion "lessons" track (hambone, hand-jive and stomp patterns) as a learning angle.

## Layout

```
index.html              UI: mode, training, calibration, songs, lab
js/app.js               mic, modes, calibration, game loop, canvas highway
js/choir.js             synthesized choir: formant vowels, ensemble, reverb
js/harmony.js           chord symbols, song progressions, voice leading
js/detect.js            onset detection, features, few-shot k-NN classifier
js/game.js              levels, chart generation, judging, calibration maths
js/capture-worklet.js   AudioWorklet that streams mic samples with clock stamps
test/game.test.js       detector, classifier, chart, judge and harmony tests
test/synth-hits.js      synthetic thump/slap/clap/snap generator
```
