# Resonant

A rhythm rail shooter where every shot is a note. Hold and sweep to lock on to up to eight targets, then let go:
each shot lands on the beat and plays a note of the song. Eight worlds, eight songs, eight guardians, and a director that
adjusts the pace to how you play.

**Trailer:** [trailer/resonant-trailer.mp4](trailer/resonant-trailer.mp4) (45.8 s, 1080p), also at
https://haydenautomates.com/resonant/trailer/resonant-trailer.mp4. Made with `#record` and `tools/trailer`.

## Play locally

```bash
python3 -m http.server 8000
```

Then open http://localhost:8000. Sound is on, so turn your speakers up.

## How to play

- **Sweep:** hold the mouse (or your finger) and drag across targets to lock up to eight. Big ones take three locks.
- **Release:** every shot lands on the next sixteenth note and plays a note of the song.
- **Ride the beat:** release on the pulse for ×1.5. Eight locks in one volley is an Octave, ×2.
- **Stay in harmony:** red shards hurt, gold seeds heal.
- **Guardian:** after four waves, break the guardian's petals to drop its shield, then aim for the core.

## Develop

- Tests: `node --test tests/*.test.mjs`
- Built with [three.js](https://threejs.org) r169 and the Web Audio API. No build step.
- Read `CLAUDE.md` before working on it, and log your work in `docs/log/`.
