#!/usr/bin/env python3
"""Makes tests/library, a few pictures for the tests, from a finished library: samples.py LIBRARY TITLE...

Run it again after EDITION in treatment.js was raised.
"""
import json, pathlib, shutil, sys

source, target = pathlib.Path(sys.argv[1]), pathlib.Path(__file__).resolve().parent / "library"
pictures = {p["title"].get("en"): p for p in json.loads((source / "catalog.json").read_text())["pictures"]}
wanted = [pictures[title] for title in sys.argv[2:]]
shutil.rmtree(target, ignore_errors=True)
for p in wanted:
    for name in (f"drawings/{p['id']}-{p['level']}.bin", f"thumbs/{p['id']}.jpg"):
        (target / name).parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(source / name, target / name)
(target / "catalog.json").write_text(json.dumps({"format": 1, "pictures": wanted}, ensure_ascii=False, separators=(",", ":")))
print(len(wanted), "pictures")
