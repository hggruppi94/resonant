# Makes Resonant's realm art on Hayden's PC with the same tools platformer-1 settled on:
#   Qwen-Image-Edit-2511 through ComfyUI (pictures) and TRELLIS.2 (pictures into 3D models).
# It reuses platformer-1's own scripts (tools/trellis_stages/qwen_edit.py and trellis.py) rather than
# copying them, so any fix made there helps here too.
#
#   python tools/art/make_art.py [realm ...] [--only backdrops|props|pictures] [--seeds 2] [--spec realms|worlds] [--no-guardians]
#
# --spec worlds reads world_art.json instead: each world's own backdrop, props and guardian, written to
# assets/worlds/<world>/. --only pictures stops before the 3D step, so the pictures can be picked first.
#
# For each realm in tools/art/realm_art.json it paints a wide backdrop and one picture per prop (several
# seeds, the best kept by hand later if wanted), builds each prop with TRELLIS.2, and writes everything to
# assets/realms/<realm>/ with a manifest.json the game reads. Already-made files are skipped, so it can be
# stopped and run again. It starts ComfyUI and the TRELLIS.2 server itself if they are not running, and
# asks ComfyUI to free the graphics card before TRELLIS.2 starts, because both will not fit in 12 GB.
import json, os, struct, subprocess, sys, time, urllib.request, zlib
from pathlib import Path

HERE = Path(__file__).resolve().parent
REPO = HERE.parent.parent
GAME_DEV = Path(os.environ.get("GAME_DEV", "C:/Users/hggru/Game_dev"))
PF1 = next((p for p in [GAME_DEV / "Platformer 1", GAME_DEV / "platformer-1", GAME_DEV / "pf1-ai-rebuild"] if (p / "tools/trellis_stages/qwen_edit.py").exists()), None)
COMFY_BAT = GAME_DEV / "ai3d/comfyui/ComfyUI_windows_portable/run_nvidia_gpu.bat"
TRELLIS_BAT = GAME_DEV / "ai3d/trellis_local/serve.bat"
COMFY, TRELLIS = "http://127.0.0.1:8188", "http://127.0.0.1:7960"
WORK = REPO / "tools/art/work"
OUT = REPO / "assets/realms"
SPECS = {"realms": "realm_art.json", "worlds": "world_art.json"}


def up(url):
    try:
        urllib.request.urlopen(url, timeout=3)
        return True
    except Exception:
        return False


def start(bat, url, name):
    if up(url):
        return
    print(f"Starting {name} ({bat}) ...")
    subprocess.Popen(["cmd", "/c", "start", name, str(bat)], cwd=str(bat.parent))
    for _ in range(180):
        if up(url):
            print(f"{name} is up.")
            return
        time.sleep(5)
    sys.exit(f"{name} did not start within 15 minutes. Start it by hand and run this again.")


def grey_png(path, w, h, v=200):
    """A plain grey canvas for Qwen to paint on, written with the standard library only."""
    raw = b"".join(b"\x00" + bytes([v, v, v]) * w for _ in range(h))
    chunk = lambda t, d: struct.pack(">I", len(d)) + t + d + struct.pack(">I", zlib.crc32(t + d) & 0xFFFFFFFF)
    path.write_bytes(b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", w, h, 8, 2, 0, 0, 0))
                     + chunk(b"IDAT", zlib.compress(raw, 9)) + chunk(b"IEND", b""))


def qwen(out, prompt, canvas, seed, size):
    if out.exists():
        return
    print(f"  picture {out.relative_to(REPO)}")
    subprocess.run([sys.executable, str(PF1 / "tools/trellis_stages/qwen_edit.py"), str(out), prompt, str(canvas),
                    "--seed", str(seed), "--size", str(size)], check=True)


def free_comfy():
    try:
        req = urllib.request.Request(COMFY + "/free", data=json.dumps({"unload_models": True, "free_memory": True}).encode(),
                                     headers={"Content-Type": "application/json"})
        urllib.request.urlopen(req, timeout=30)
        print("Asked ComfyUI to free the graphics card.")
    except Exception as e:
        print(f"(Could not ask ComfyUI to free memory: {e}. If TRELLIS.2 runs out of memory, close ComfyUI.)")


NO_GUARDIANS = "--no-guardians" in sys.argv


def items(spec, job):
    """Every 3D model a realm or world needs: its props, plus its guardian when it has one.
    --no-guardians leaves the guardians out, so props can be built while the guardian pictures are still being picked."""
    # A world can set its own prop style, so its props are made in its own materials (paper, ice, lava...).
    out = {n: (d, job.get("prop_style", spec["prop_style"])) for n, d in job.get("props", {}).items()}
    if job.get("guardian") and not NO_GUARDIANS:
        # A world can override the guardian style: the default asks for a creature, which turns a machine into a giant.
        out["guardian"] = (job["guardian"], job.get("guardian_style", spec["guardian_style"]))
    return out


def main():
    global OUT
    if not PF1:
        sys.exit("Could not find platformer-1's tools/trellis_stages under Game_dev. Set GAME_DEV or edit PF1 at the top.")
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    opts = {sys.argv[i][2:]: sys.argv[i + 1] for i in range(1, len(sys.argv) - 1) if sys.argv[i].startswith("--")}
    args = [a for a in args if a not in opts.values()]
    spec = json.loads((HERE / SPECS[opts.get("spec", "realms")]).read_text(encoding="utf-8"))
    OUT = REPO / spec.get("out", "assets/realms")
    realms = args or list(spec["realms"])
    only, seeds = opts.get("only"), int(opts.get("seeds", 2))
    WORK.mkdir(parents=True, exist_ok=True)
    wide, square = WORK / "canvas_wide.png", WORK / "canvas_square.png"
    grey_png(wide, 2048, 1024, 8)
    grey_png(square, 1024, 1024, 200)

    # Stage 1: every picture, while ComfyUI has the graphics card. ComfyUI is started only when a picture is
    # actually missing: a props-only rerun whose pictures already exist would otherwise start it for nothing,
    # and starting it from a background shell hangs.
    jobs = []
    for r in realms:
        job, d = spec["realms"][r], OUT / r
        d.mkdir(parents=True, exist_ok=True)
        if only != "props":
            jobs.append((d / "backdrop.png", f"Paint over the whole canvas: {job['backdrop']}. {spec['style']}. Wide panoramic view.", wide, 7, 1448))
        if only != "backdrops":
            for name, (desc, style) in items(spec, job).items():
                # A guardian gets one extra picture to choose from, because it is the one everyone remembers.
                for s in range(seeds + (name == "guardian")):
                    jobs.append((WORK / f"{r}_{name}_{s}.png", f"{desc}. {style}", square, 11 + s * 17, 1024))
    # A shrunk backdrop is kept as backdrop.webp, which counts as made too.
    jobs = [j for j in jobs if not j[0].exists() and not j[0].with_suffix(".webp").exists()]
    if jobs:
        start(COMFY_BAT, COMFY, "ComfyUI")
        for j in jobs:
            qwen(*j)
        free_comfy()
    else:
        print("Every picture already exists, so ComfyUI isn't needed.")

    # Stage 2: props into 3D with TRELLIS.2. Seed 0's picture is used unless a <realm>_<prop>_pick.png exists
    # (copy whichever seed you prefer to that name to choose it).
    if only == "pictures":
        print(f"Pictures are in {WORK}. Copy the one you like to <name>_pick.png, then run again without --only.")
        return
    if only != "backdrops":
        # Likewise TRELLIS.2 starts only when a model is missing.
        if any(not (OUT / r / f"{n}.glb").exists() for r in realms for n in items(spec, spec["realms"][r])):
            start(TRELLIS_BAT, TRELLIS, "TRELLIS.2")
        for r in realms:
            for name in items(spec, spec["realms"][r]):
                glb = OUT / r / f"{name}.glb"
                if glb.exists():
                    continue
                pick = WORK / f"{r}_{name}_pick.png"
                src = pick if pick.exists() else WORK / f"{r}_{name}_0.png"
                tmp = WORK / f"trellis_{r}_{name}"
                print(f"  model {glb.relative_to(REPO)} from {src.name}")
                subprocess.run([sys.executable, str(PF1 / "tools/trellis_stages/trellis.py"), str(src), str(tmp), "local"], check=True)
                (tmp / "trellis.glb").replace(glb)

    # The manifest says which files exist, so the game only fetches what is there.
    for r in realms:
        d = OUT / r
        bd = next((b for b in ("backdrop.webp", "backdrop.png") if (d / b).exists()), None)
        man = {"backdrop": bd,
               "props": {n: f"{n}.glb" for n in spec["realms"][r].get("props", {}) if (d / f"{n}.glb").exists()}}
        if (d / "guardian.glb").exists():
            man["guardian"] = "guardian.glb"
        (d / "manifest.json").write_text(json.dumps(man, indent=2), encoding="utf-8")
        print(f"{r}: backdrop {'yes' if man['backdrop'] else 'no'}, props {', '.join(man['props']) or 'none'}")
    # One index of every realm that has art, so the game fetches only those manifests and the
    # live page logs no missing-file errors for realms still waiting on their art.
    have = sorted(d.name for d in OUT.iterdir() if (d / "manifest.json").exists())
    (OUT / "index.json").write_text(json.dumps(have), encoding="utf-8")
    # Shrink the new art (about 107 MB to 7 MB) so the live page loads quickly. Needs node and the packages
    # listed at the top of shrink.mjs; without them the art still works, it is just large.
    try:
        subprocess.run(["node", str(HERE / "shrink.mjs"), str(OUT)], check=True, cwd=str(REPO))
    except Exception as e:
        print(f"(Could not shrink the art: {e}. Run node tools/art/shrink.mjs before committing it.)")
    print("Done. Open the game to see it, then commit assets/realms when you like it.")


if __name__ == "__main__":
    main()
