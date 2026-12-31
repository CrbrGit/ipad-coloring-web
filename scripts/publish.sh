#!/usr/bin/env bash
# Brings the pictures repository, which the apps read, in line with a finished library, as library/prepare.py makes it.
#   scripts/publish.sh LIBRARY         show what would change
#   scripts/publish.sh LIBRARY --push  publish it
# PICTURES_REPO may name another repository.
set -euo pipefail
usage() { sed -n '2,5p' "$0" >&2; exit 2; }
[ $# -ge 1 ] && [ -f "$1/catalog.json" ] || usage
case "${2:-}" in ""|--push) ;; *) usage ;; esac
library=$(cd "$1" && pwd)
cd "$(dirname "$0")/.."
email=$(git config user.email)
case "$email" in *@users.noreply.github.com) ;; *) echo "Set git's user.email here to your address at users.noreply.github.com: commits are public." >&2; exit 1 ;; esac

mkdir -p "$HOME/.cache"
work=$(mktemp -d "$HOME/.cache/publish.XXXXXX")
trap 'rm -rf "$work"' EXIT
git clone -q --depth 1 "${PICTURES_REPO:-git@github.com:CrbrGit/ipad-coloring-pictures.git}" "$work"
rm -rf "$work/drawings" "$work/thumbs"
# Only what the list names, and only if it is complete.
python3 - "$library" "$work" <<'PY'
import json, pathlib, shutil, sys
source, target = map(pathlib.Path, sys.argv[1:])
pictures = json.loads((source / "catalog.json").read_text("utf-8"))["pictures"]
if not pictures:
    sys.exit("The list is empty. Nothing was changed.")
for p in pictures:
    missing = [name for name in ("author", "source", "license") if not p.get(name)]
    if missing:
        sys.exit(f"{p['title'].get('en', p['id'])}: {', '.join(missing)} not given. Nothing was changed.")
    for name in (f"drawings/{p['id']}-{p['level']}.bin", f"thumbs/{p['id']}.jpg"):
        (target / name).parent.mkdir(exist_ok=True)
        shutil.copyfile(source / name, target / name)
shutil.copyfile(source / "catalog.json", target / "catalog.json")
print(len(pictures), "pictures in the library")
PY
cd "$work"
git add -A
if git diff --cached --quiet; then echo "Nothing to publish."; exit 0; fi
git diff --cached --stat=100 | tail -n 15
[ "${2:-}" = --push ] || { echo "Not published: add --push."; exit 0; }
git -c user.name=CrbrGit -c user.email="$email" commit -qm "Update the pictures"
git push -q
echo "Published. The apps see it in a few minutes."
