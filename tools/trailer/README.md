# Trailer

1. Capture each stretch (runs headless; a GPU is not needed because time is virtual):
   `node tools/trailer/capture.mjs <dir>/A 0 1 10 0 2.5` (stage, wave, seconds, music layer, warm-up).
   The stretches for the current cut are in `cuts.json`; the log entry for Dec 6 lists their stage and wave.
2. `node tools/trailer/make.mjs <dir> trailer.mp4`.

Set `THREE_DIR` to a local `three@0.169.0` package where jsDelivr is unreachable.

## The action cut (draft 9)

`action.json` is the upbeat cut: gameplay takes with the HUD (`SHOT=play`, the trailer tempo and key but the game's
own camera), a one-second montage of film shots and three guardian fights, over the `drive` beat. The game is still
changing (Dec 22, "Make the game more fun"), so redo the takes on the new build with these capture lines
(name, SHOT, stage, wave, seconds, layer, warm-up), then `CINE=action.json` for titles.mjs and cine.mjs:

    tidal play 0 1 2.8 3 2.08     verdant play 1 1 2.8 3 2.08    frost play 2 2 2.8 3 2.08     orbit play 3 1 2.8 3 2.08
    neon play 4 1 2.8 3 2.08      ember play 5 1 2.8 3 2.08      cipher play 6 1 2.8 3 2.08    opal play 7 1 2.8 3 2.08
    mtidal push 0 2 2.8 3 2.08    mverdant rise 1 2 2.8 3 2.08   mfrost low 2 1 2.8 3 2.08     mneon push 4 2 2.8 3 2.08
    mopal low 7 2 2.8 3 2.08      mcipher push 6 2 2.8 3 2.08    gember play 5 4 8 3 0.8       gneon play 4 4 8 3 0.8
    gcipher play 6 4 14 3 0.8     cres play 5 2 4.3 3 2.08 (CRESC=0.3)

CRESC=<seconds> fills the meter and fires Crescendo at that point (draft 10 uses it on neon 0.2, cres 0.3,
mfrost and mopal 0.1).

A `play` take never fills Crescendo by itself; set CRESC to fire it on cue.
