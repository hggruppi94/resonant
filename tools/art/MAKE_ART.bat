@echo off
rem Double-click to make Resonant's realm art on this PC (Qwen-Image-Edit + TRELLIS.2).
rem It takes about an hour the first time. You can close it and double-click again: finished files are kept.
cd /d "%~dp0..\.."
echo Making Resonant's realm art. Leave this window open.
python tools\art\make_art.py %*
echo.
echo Finished. Press any key to close.
pause >nul
