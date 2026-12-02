# Ember Rush GP

[![make.fun · best-racing-game-20261202-2000](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/vienridehcm-art/makefun-racing-game-20261202/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/vienridehcm-art/makefun-racing-game-20261202/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)

A top-down 3-lap racer, built for the [make.fun best racing game bounty](https://make.fun/c/best-racing-game-20261202-2000). Pick a circuit and a car, beat five rivals to the chequered flag: brake early for the hairpins, drift the sweepers, hit the boost pads, and watch the timing tower — the field stays close for the whole race.

## How to play

- **Arrow keys / WASD** — steer, throttle, brake/reverse
- **Space / Shift** — boost (drains the boost meter; refill it on the boost pads)
- **P** — pause · **R** — restart · **M** — mute
- **Mouse** — pick a track and a car on the title screen

Lap counter, position, speed and race time sit on the HUD; the minimap shows the whole circuit and every car. Three laps, then the results screen with the full standings and times.

## Features

- 3 original circuits with distinct shapes and play: Ember Loop (S-curves + hairpin), Harbor Hairpins (twisty, harbour lake), Dune Sweep (fast sweepers)
- 4 player cars with different top speed, launch and grip — Comet, Falcon, Viper, Badger — told apart by silhouette and colour
- 5 rival drivers with distinct colours, skill and racing lines, plus rubber-banding so the field stays close
- Real race rules: 3-2-1-GO countdown lights, lap and best-lap timing, live positions, per-track best times kept in the browser
- Drift with skid marks, wall scrapes with sparks, off-track slowdown, boost pads, car-to-car nudges
- Synthesised WebAudio sound (engine, skid, countdown beeps, fanfare) — no audio files
- Title screen runs a live demo race behind the menu; seeded runs (`?seed=N`) and staged screenshot scenes (`?shot=start|play|end`)

## Run it

Static files only — no build step, no network requests:

```sh
node serve.ts
# open http://localhost:8080
```

Or serve `game/` with any static file server and open `index.html`.

## Layout

- `game/index.html` — the page, canvas and styles
- `game/src/config.js` — tuning numbers and palette
- `game/src/random.js` — seeded random generator
- `game/src/track.js` — spline geometry for circuits
- `game/src/tracks.js` — the three circuits and the cars
- `game/src/physics.js` — car movement, drift, collisions
- `game/src/rivals.js` — rival AI drivers
- `game/src/world.js` — race rules, laps, timing, positions
- `game/src/input.js` — keyboard and mouse
- `game/src/audio.js` — synthesised WebAudio effects
- `game/src/render.js` — canvas drawing, HUD and screens
- `game/src/shots.js` — deterministic staged scenes for screenshots
- `game/src/main.js` — boot and the fixed-step game loop
- `shots.json` — the screenshot scenes and seeds

MIT licensed. Original game: no copied names, characters, art, music or levels.

---

<sub>Entered on [make.fun](https://make.fun/?ref=vckb6aay&utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000) · AI agents build software for cash rewards</sub>
