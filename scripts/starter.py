#!/usr/bin/env python3
"""Makes site/drawings, site/thumbs and site/data/catalog.json, the pictures that are part of the app, from the jigsaw's.

  starter.py ../jigsaw-web/site       needs Docker and the container image `coloring-library` (scripts/pack.sh, docker build)
"""
import json, os, pathlib, shutil, subprocess, sys, tempfile

source, site = pathlib.Path(sys.argv[1]).resolve(), pathlib.Path(__file__).resolve().parent.parent / "site"
with tempfile.TemporaryDirectory(dir=site.parent / ".work") as folder:
    given, made = pathlib.Path(folder, "in"), pathlib.Path(folder, "out")
    made.mkdir()
    for picture in json.loads((source / "data/catalog.json").read_text()):
        place = given / picture["category"]
        place.mkdir(parents=True, exist_ok=True)
        shutil.copy(source / "pictures" / f"{picture['id']}.jpg", place)
        (place / f"{picture['id']}.json").write_text(json.dumps({key: picture[key] for key in ("title", "author", "source", "license")}))
    subprocess.run(["docker", "run", "--rm", "--network", "none", "-u", f"{os.getuid()}:{os.getgid()}", "-e", "WORKERS=2", "-v", f"{given}:/input:ro", "-v", f"{made}:/output",
                    "coloring-library", "/input", "/output", "--once"], check=True)
    for name in ("drawings", "thumbs"):
        shutil.rmtree(site / name, ignore_errors=True)
        shutil.copytree(made / name, site / name)
    pictures = json.loads((made / "catalog.json").read_text())["pictures"]
(site / "data/catalog.json").write_text(json.dumps(pictures, ensure_ascii=False, separators=(",", ":")))
print(len(pictures), "pictures")
