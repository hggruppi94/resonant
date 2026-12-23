# Resonant

A rhythm rail shooter for the browser, built by Hayden. The player rides down a tunnel of light, holds and sweeps
to lock up to eight targets, and lets go: every shot lands on the next sixteenth note and plays a note in the
song's key. Eight hand-built worlds (Tidal, Verdant, Frost, Orbit, Neon, Ember, Cipher, Opal), each with its own palette,
scale, tempo, art and guardian. A director reads every wave and turns the intensity up or down to fit the player.

Resonant is a stand-alone game. It is inspired by the feel of synesthetic rail shooters, but every name, stage,
guardian, sound and look is original: never borrow characters, music, names or art from any existing game.

Read this first in every session so each one builds on the last instead of starting over.

## Where things are

- `index.html`: the page, the HUD, the menus and the three.js import map (pinned to three r169 on jsDelivr).
- `src/stages.js`: the eight stages as plain data, plus `validateStage()` and `VIEWS`. Add or change a stage here.
  Each stage's `views` says which way the camera turns for each wave (ahead, right, left, up, behind); enemies in
  that wave come from that direction. Guardians are always faced head-on.
- `src/rules.js`: every game rule with no three.js, audio or DOM in it (timing, scoring, the director, wave
  building, music layers), so node can test it.
- `src/audio.js`: the song, synthesised with Web Audio and scheduled ahead of the clock. Shots are notes on the
  same clock, which is why they always land in time.
- `src/world.js`: the three.js scene: the hex tunnel, star streaks, target meshes, shots, particles, reticles,
  the camera lean and the bloom that pulses on the beat.
- `src/realms.js`: the eight realms (whole environments) a stage rides through, with portals between them
  (`World.portalTo`). `src/art.js` loads generated art from `assets/realms/<realm>/` when it exists, and each
  world's own backdrop, props and guardian model from `assets/worlds/<stage id>/` when that world is chosen.
- `tools/art/`: `MAKE_ART.bat` makes realm art on Hayden's PC (Qwen-Image-Edit via ComfyUI, then TRELLIS.2), using
  platformer-1's `tools/trellis_stages` scripts. Prompts in `realm_art.json` (realms) and
  `world_art.json` (`--spec worlds`: each world's backdrop, props, guardian); keep them original.
  `shrink.mjs` compresses the art before it is committed (about 107 MB to 7 MB); make_art.py runs it.
- `src/goo.js`: Opal's iridescent goo: the unlit sheen shader (rainbow film, highlight, rim, haze), bubbles, the
  pastel sky and the goo shapes (castles, dripping isles, melting cubes, the goo drop). Used by the `goo` and
  `drift` realms, Opal's bubbles and its melting-cube set piece. A realm can set `glare` (bloom threshold) and
  `dim` ([brightness, saturation] of the env pass); Opal's daylight realms use them so the sky stays pastel.
- `src/sea.js`: Tidal's underwater realms (kelp, trench, moonpool). `src/forest.js`: Verdant's (grove, undergrowth,
  clearing). `src/frost.js`: Frost's (nave, lake, belltower). `src/night.js`: Orbit's (cloudsea, starfield, moonrise). `src/market.js`: Neon's (market, canal, plaza). `src/volcano.js`: Ember's (lavariver, caldera, heart). `src/cipher.js`: Cipher's (datarain, circuit, kernel). Opal's lair `lagoon` is in realms.js. All build from the shared pieces in `src/scenery.js`. Each world's `sense` in stages.js picks its
  band (audio.js `BANDS`), motes, shots, lock rings, camera bob, current and font; every world has its own now (Hayden, Dec 13);
  Cipher keeps the tech look and leans into it.
- `src/arena.js`: the guardian's arena: each fight phase shifts the lair's colour and closes a ring of the world's
  things around you; its rules (`ARENA`, `GUARD`, stun crystals) are in rules.js.
- `src/life.js`: each world's living creatures and its once-a-ride set piece (`stage.life` in stages.js).
- `src/steer.js`: edge steering: the aim pushed into the outer 18% of the view (never while holding to lock) turns the camera on top of the
  wave's view, then eases back. Pure, so node tests it. Ride modes only; soft play has its own free movement.
  `driftAt` there is the slow camera drift: it moves the camera but keeps it looking at one point out by the enemies, so they stay put.
  `panFor`/`panStep` turn the camera along with the enemies in waves from the left and right (`World.pan`).
- `src/indicators.js`: arrows on the edge of the view pointing at enemies out of sight (placing and grouping are pure; `drawMarks()` in main.js feeds it).
- `src/pad.js`: controller and keyboard input, read once a frame; `ASSIST` sets the aim assist.
- `src/adventure.js`: soft play (Adventure and Creative modes): a spirit you move freely round a world's island,
  with its own scene and composer on the shared renderer. Its rules (`SOFT`, `stoneNote`, `bump`...) are in `rules.js`.
- Crescendo (the power-up): numbers in `rules.js` (`CRES`), run by `crescendo()` and `spawnEntry()` in main.js, kill debris and shock
  rings in world.js (`shatter`, `ring`, `blast`), the sub hit and drive in audio.js. `__app.charge(1)` in the console fills it.
- `src/main.js`: game state, spawning, lock-on, the guardian, HUD and menus.
- `tests/*.test.mjs`: node tests for stages and rules.
- `docs/log/`: the work log, one file per week, newest entry at the top, plus `INDEX.md`.

## How to work

- **Run it:** any static server from the repo root (`python3 -m http.server 8000`), then open
  `http://localhost:8000`. ES modules need http://, not file://.
- **Test:** `node --test tests/*.test.mjs`. Every stage must pass `validateStage()`.
- **Jump to a guardian:** open the page with `#guardian` and press Play. `#adventure` or `#creative` preselects soft play.
- **Check it in a browser** after any change to the look or the game loop: laptop width and a 390 px phone,
  no console errors, nothing blank. The open-3d-skills `site-check` and `frame-capture` skills fit this.
- **Rendering rules** (from open-3d-skills `threejs-scene`): ACES tone mapping, antialiasing in the composer's
  render target (not the canvas), bloom before the output pass, pixel ratio capped at 2. Keep them.
- **Budget:** under 10 ms a frame on a laptop GPU and under 300 draw calls. Shared geometries per shape; give a
  target its own material only so it can flash when hit.
- **Git:** commit to `main` with plain-language messages.
- Comments in code are full sentences that explain *why*.

## Log

Before changing a system, search `docs/log/` for its name and read what was decided. When you finish work, add an
entry at the top of the newest weekly file (date, a bold one-line summary, Hayden's words, short sub-points) and a
one-line entry at the top of `docs/log/INDEX.md`.

## Open ideas / next up

- A trailer from a `#record` tour using frame-capture, with voiceover and captions (the LeonidaLOL pipeline).
- The AI world-builder is a separate project. If it ever feeds Resonant, it must output stages that pass
  `validateStage()`.
