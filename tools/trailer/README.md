# Trailer

1. Capture each stretch (runs headless; a GPU is not needed because time is virtual):
   `node tools/trailer/capture.mjs <dir>/A 0 1 10 0 2.5` (stage, wave, seconds, music layer, warm-up).
   The stretches for the current cut are in `cuts.json`; the log entry for Dec 6 lists their stage and wave.
2. `node tools/trailer/make.mjs <dir> trailer.mp4`.

Set `THREE_DIR` to a local `three@0.169.0` package where jsDelivr is unreachable.
