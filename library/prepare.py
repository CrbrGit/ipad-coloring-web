#!/usr/bin/env python3
"""Turns a folder of pictures into the drawings that the coloring web app reads.

  prepare.py INPUT OUTPUT           keep watching, look every WATCH_SECONDS (default 60)
  prepare.py INPUT OUTPUT --once    prepare everything, then stop

INPUT/Animals/Red fox.jpg becomes a drawing titled "Red fox" in the category Animals. A file "Red fox.json" next to it may
add a title per language, author, source and licence. INPUT is only read. OUTPUT is written completely by this program.
Line drawings, such as pages of a colouring book, are recognised and keep their lines; they are for free colouring only.
COLORING_ONLY may name a second input folder, for pictures that the jigsaw, which reads INPUT too, should not show.
Pictures that make a confusing drawing are left out; "coloring": true in the .json file brings one in anyway, false leaves one out.
left-out.txt in the second folder lists more to leave out, an id (as in catalog.json) at the start of each line.
"""
import hashlib
import io
import json
import logging
import os
import pathlib
import re
import subprocess
import sys
import tempfile
import time
import unicodedata
from concurrent.futures import ThreadPoolExecutor

# Drawings made by another edition of treatment.js are made again.
EDITION = int(re.search(r"EDITION = (\d+);", pathlib.Path(__file__).with_name("treatment.js").read_text())[1])
# The size treatment.js works at.
LARGEST = 1024
LARGEST_LINES = 2048
SMALLEST = 800
MOST_PIXELS = 150_000_000
MOST_BYTES = 200_000_000
HEIF = {".heic", ".heif"}
TYPES = {".jpg", ".jpeg", ".png", ".webp", ".tif", ".tiff"} | HEIF
# Folder names, in any case and with or without accents, for the categories the app knows. Others keep their own name.
CATEGORIES = {
    "nature": "nature", "animals": "animals", "animaux": "animals", "cities": "cities", "villes": "cities", "art": "art",
    "space": "space", "espace": "space", "food": "food", "cuisine": "food", "nourriture": "food",
}
# Marks the files of the second folder; no path below a folder starts like this.
SECOND = "//"
# In the second folder: pictures left out after a look at their drawings, an id at the start of each line.
LEFT_OUT = "left-out.txt"
log = logging.getLogger("library")


def plain(text):
    return "".join(c for c in unicodedata.normalize("NFD", text) if not unicodedata.combining(c)).casefold().strip()


def text(value, most):
    return " ".join(value.split())[:most] if isinstance(value, str) else ""


def title_of(stem):
    """The file name as a title, or nothing for the numbers a camera gives."""
    name = text(stem.replace("_", " "), 120)
    return "" if re.fullmatch(r"(?i)(img|dsc[nf]?|dji|pxl|p|image|photo|screenshot|wp)?[\s\-0-9.()]*(edited|copy)?", name) else name


def details(path):
    """The checked content of the .json file next to a picture."""
    side = path.with_suffix(".json")
    try:
        if side.is_symlink() or side.stat().st_size > 65536:
            return {}
        content = json.loads(side.read_text("utf-8"))
        titles = content.get("title")
        titles = titles if isinstance(titles, dict) else {"en": titles}
        found = {"title": {key: text(titles.get(key), 120) for key in ("en", "fr") if text(titles.get(key), 120)}}
        found |= {key: text(content.get(key), 300) for key in ("author", "source", "license") if text(content.get(key), 300)}
        if isinstance(content.get("coloring"), bool):
            found["wanted"] = content["coloring"]
        return found
    except FileNotFoundError:
        return {}
    except (OSError, ValueError, AttributeError) as error:
        log.warning("%s: not usable (%s)", side, error)
        return {}


def suits(level, facts):
    """Why the drawing would be no pleasure, or nothing."""
    if level == 0:
        # Lines so open that nearly everything is one area, or hardly any area a finger can hit.
        if facts["areas"] < 12 or facts["largest"] > 0.93:
            return f"hardly anything to colour in ({facts['areas']} areas)"
        if facts["tiny"] > 0.65:
            return f"too many tiny areas ({facts['tiny']:.0%}, at most 65%)"
        return ""
    # Better fewer pictures than some in which nobody knows what they show.
    if facts["like"] < 0.72 or facts["shapes"] < 0.85:
        return f"things in it are hard to recognise ({facts['like']:.2f}, at least 0.72; shapes {facts['shapes']:.2f}, at least 0.85)"
    if facts["areas"] < 60 or facts["colours"] < 8:
        return f"hardly anything to colour in ({facts['areas']} areas, {facts['colours']} colours)"
    if facts["spread"] < 10:
        return f"almost the same colour everywhere ({facts['spread']:.0f}, at least 10)"
    if facts["tiny"] > 0.6:
        return f"too many tiny areas ({facts['tiny']:.0%}, at most 60%)"
    return ""


# Converting, in a process of its own: a broken or huge picture can then never stop the watching.

def convert(source, folder):
    """Writes drawing.bin and thumb.jpg into `folder` and prints what treat.mjs found."""
    from PIL import Image

    Image.MAX_IMAGE_PIXELS = MOST_PIXELS
    if source.suffix.lower() in HEIF:
        decoded = folder / "decoded.jpg"
        subprocess.run(["heif-dec", "-q", "95", str(source), str(decoded)], check=True, stdout=subprocess.DEVNULL)
        source_bytes = decoded.read_bytes()
        decoded.unlink()
    else:
        source_bytes = source.read_bytes()
    image = Image.open(io.BytesIO(source_bytes))
    image, found = treated(image, folder, LARGEST)
    if found.get("lines"):
        image, found = treated(Image.open(io.BytesIO(source_bytes)), folder, LARGEST_LINES)
    small = Image.frombytes("RGB", tuple(found["small"]), (folder / "small.rgb").read_bytes())
    small.save(folder / "thumb.jpg", "JPEG", quality=72, optimize=True, progressive=True)
    print(json.dumps({"width": image.width, "height": image.height, "level": found["level"], "facts": found["facts"]}))


def treated(image, folder, largest):
    """Gives the picture as large as wanted, and what treat.mjs found."""
    from PIL import Image, ImageCms, ImageOps

    if image.width * image.height > MOST_PIXELS:
        raise ValueError("too many pixels")
    if max(image.size) < SMALLEST:
        raise ValueError(f"too small, {image.width} x {image.height}")
    if not 1 / 3 <= image.width / image.height <= 3:
        raise ValueError(f"too narrow, {image.width} x {image.height}")
    profile = image.info.get("icc_profile")
    if image.format == "JPEG":
        image.draft("RGB", (largest, largest))
    image = ImageOps.exif_transpose(image)
    if profile and image.mode == "RGB":
        try:
            image = ImageCms.profileToProfile(image, ImageCms.ImageCmsProfile(io.BytesIO(profile)), ImageCms.createProfile("sRGB"))
        except ImageCms.PyCMSError:
            pass
    if image.mode in ("RGBA", "LA", "PA", "P"):
        image = image.convert("RGBA")
        image = Image.alpha_composite(Image.new("RGBA", image.size, "white"), image)
    image = image.convert("RGB")
    if largest == LARGEST_LINES:
        # Smaller ones are enlarged, which makes their lines smooth.
        scale = largest / max(image.size)
        image = image.resize((round(image.width * scale), round(image.height * scale)), Image.Resampling.LANCZOS)
    else:
        image.thumbnail((largest, largest), Image.Resampling.LANCZOS)
    program = pathlib.Path(__file__).with_name("treat.mjs")
    run = subprocess.run(["node", str(program), str(image.width), str(image.height), str(folder), "lines" if largest == LARGEST_LINES else ""], input=image.tobytes(), capture_output=True)
    if run.returncode:
        raise ValueError((run.stderr.decode(errors="replace").strip().splitlines() or ["the treatment stopped"])[-1])
    return image, json.loads(run.stdout)


def converted(source, folder):
    run = subprocess.run([sys.executable, "-I", __file__, "--convert", str(source), str(folder)], capture_output=True, text=True, timeout=300)
    if run.returncode:
        raise ValueError((run.stderr.strip().splitlines() or [f"stopped with {run.returncode}, perhaps out of memory"])[-1][:300])
    return json.loads(run.stdout)


class Library:
    def __init__(self, source, target, second=None):
        self.sources, self.target = {"": source} | ({SECOND: second} if second else {}), target
        self.state_file = target / ".state.json"
        for name in ("drawings", "thumbs"):
            (target / name).mkdir(parents=True, exist_ok=True)
        try:
            self.state = json.loads(self.state_file.read_text())
            if self.state.get("format") != 1 or self.state.get("edition") != EDITION:
                raise ValueError
        except (OSError, ValueError, AttributeError):
            self.state = {"format": 1, "edition": EDITION, "files": {}, "pictures": {}, "unsuitable": {}}
        self.seen, self.left_out = {}, set()

    def write(self, path, data, mode=0o644):
        """Replaces a file in one step, so that nobody ever reads half of one."""
        handle, temporary = tempfile.mkstemp(dir=self.target, prefix=".new-")
        try:
            with os.fdopen(handle, "wb") as file:
                file.write(data)
            os.chmod(temporary, mode)
            os.replace(temporary, path)
        except BaseException:
            pathlib.Path(temporary).unlink(missing_ok=True)
            raise

    def path(self, name):
        return self.sources[SECOND] / name[len(SECOND):] if name.startswith(SECOND) else self.sources[""] / name

    def scan(self):
        """All pictures in the input folders, as path: [size, time, wanted], and the list of those left out, so that a change of it counts for all."""
        try:
            content = (self.sources[SECOND] / LEFT_OUT).read_text("utf-8") if SECOND in self.sources else ""
        except FileNotFoundError:
            content = ""
        self.left_out = {line.split()[0] for line in content.splitlines() if line.strip()}
        version = [hashlib.sha256(content.encode()).hexdigest()[:10]] if self.left_out else []
        return {prefix + name: mark + version for prefix, source in self.sources.items() for name, mark in self.scan_one(source).items()}

    def scan_one(self, source):
        def failed(error):
            raise error
        found = {}
        for folder, folders, files in os.walk(source, onerror=failed):
            folders[:] = sorted(f for f in folders if not f.startswith((".", "@", "#")))
            for name in sorted(files):
                path = pathlib.Path(folder, name)
                if name.startswith(".") or path.suffix.lower() not in TYPES or path.is_symlink():
                    continue
                try:
                    info = path.stat()
                except FileNotFoundError:
                    continue
                found[path.relative_to(source).as_posix()] = [info.st_size, info.st_mtime_ns, details(path).get("wanted")]
        return found

    def update(self, settle=True):
        """Looks once. Gives the number of pictures still being copied."""
        found = self.scan()
        files, pictures = self.state["files"], self.state["pictures"]
        for second in (False, True):
            if any(name.startswith(SECOND) == second for name in files) and not any(name.startswith(SECOND) == second for name in found):
                log.warning("the %s folder is empty; nothing is removed, in case it is not mounted", "second input" if second else "input")
                return 0
        waiting = [name for name, mark in found.items() if settle and files.get(name, {}).get("mark") != mark and self.seen.get(name) != mark]
        self.seen = found
        # The same for all pictures found together, so that those stay sorted by title.
        self.now = int(time.time())
        last_catalog = time.monotonic()
        new = [name for name, mark in found.items() if name not in waiting and files.get(name, {}).get("mark") != mark]
        with ThreadPoolExecutor(max(1, int(os.environ.get("WORKERS", "1")))) as pool:
            for name, (key, error) in zip(new, pool.map(lambda name: self.attempt(name, found[name]), new)):
                files[name] = {"mark": found[name]} | ({"id": key} if key else {"error": error})
                log.info("added %s", name) if key else log.warning("left out %s: %s", name, error)
                if time.monotonic() - last_catalog > 30:
                    self.publish(found)
                    last_catalog = time.monotonic()
        for name in [name for name in files if name not in found]:
            log.info("removed %s", name)
            del files[name]
        self.publish(found)
        used = {file.get("id") for file in files.values()}
        for key in [key for key in pictures if key not in used]:
            del pictures[key]
        # Also what an earlier edition left behind.
        needed = {part for key, picture in pictures.items() for part in self.parts(key, picture["level"])}
        for folder in ("drawings", "thumbs"):
            for path in (self.target / folder).iterdir():
                if path not in needed:
                    path.unlink()
        self.save()
        return len(waiting)

    def attempt(self, name, mark):
        try:
            return self.add(self.path(name), mark[0], mark[2]), None
        except (OSError, ValueError, subprocess.SubprocessError) as error:
            return None, str(error)

    def parts(self, key, level):
        return [self.target / "drawings" / f"{key}-{level}.bin", self.target / "thumbs" / f"{key}.jpg"]

    def add(self, path, size, wanted):
        if wanted is False:
            raise ValueError("not wanted, says its .json file")
        if size > MOST_BYTES:
            raise ValueError("file too large")
        with path.open("rb") as file:
            digest = hashlib.file_digest(file, "sha256").hexdigest()
        # Named after its content: moving or renaming a picture does not disturb a drawing in progress.
        key = f"p-{digest[:16]}"
        if key in self.left_out:
            raise ValueError(f"listed in {LEFT_OUT}")
        if key in self.state["pictures"] and all(part.exists() for part in self.parts(key, self.state["pictures"][key]["level"])):
            return key
        if not wanted and key in self.state["unsuitable"]:
            raise ValueError(self.state["unsuitable"][key])
        with tempfile.TemporaryDirectory() as folder:
            folder = pathlib.Path(folder)
            found = converted(path, folder)
            reason = "" if wanted else suits(found["level"], found["facts"])
            if reason:
                self.state["unsuitable"][key] = reason
                raise ValueError(reason)
            contents = [(folder / name).read_bytes() for name in ("drawing.bin", "thumb.jpg")]
        for part, content in zip(self.parts(key, found["level"]), contents):
            self.write(part, content)
        self.state["pictures"][key] = {"width": found["width"], "height": found["height"], "level": found["level"], "areas": found["facts"]["areas"],
                                       "version": hashlib.sha256(b"".join(contents)).hexdigest()[:10], "added": self.now, "like": round(found["facts"].get("like", 1), 3)}
        return key

    def publish(self, found):
        """Writes the list the app reads, if it changed."""
        entries, added = {}, {}
        for name, file in self.state["files"].items():
            key = file.get("id")
            if name not in found or not key or key in entries:
                continue
            path = pathlib.PurePosixPath(name.removeprefix(SECOND))
            facts = dict(self.state["pictures"][key])
            # Pictures from before this was recorded count as the oldest.
            added[key] = facts.pop("added", 0)
            facts.pop("like", None)
            folder = path.parts[0] if len(path.parts) > 1 else ""
            more = details(self.path(name))
            more.pop("wanted", None)
            title = {"en": title_of(path.stem)} if title_of(path.stem) else {}
            entries[key] = {"id": key, "category": CATEGORIES.get(plain(folder), text(folder.replace("_", " "), 40)),
                            **more, "title": title | more.get("title", {}), **facts}
        content = json.dumps({"format": 1, "pictures": [entries[key] for key in sorted(entries, key=lambda k: (-added[k], entries[k]["category"], entries[k]["title"].get("en", ""), k))]},
                             ensure_ascii=False, separators=(",", ":")).encode()
        path = self.target / "catalog.json"
        if not path.exists() or path.read_bytes() != content:
            self.write(path, content)
            log.info("%d drawings published", len(entries))
        self.save()

    def save(self):
        content = json.dumps(self.state, ensure_ascii=False).encode()
        if not self.state_file.exists() or self.state_file.read_bytes() != content:
            self.write(self.state_file, content, 0o600)


def main():
    if len(sys.argv) == 4 and sys.argv[1] == "--convert":
        try:
            return convert(pathlib.Path(sys.argv[2]), pathlib.Path(sys.argv[3]))
        except Exception as error:
            sys.exit(f"{type(error).__name__}: {error}" if not isinstance(error, ValueError) else str(error))
    if len(sys.argv) not in (3, 4) or sys.argv[3:] not in ([], ["--once"]):
        sys.exit(__doc__)
    logging.basicConfig(level=logging.INFO, format="%(message)s", stream=sys.stdout)
    try:
        second = os.environ.get("COLORING_ONLY")
        library = Library(pathlib.Path(sys.argv[1]), pathlib.Path(sys.argv[2]), pathlib.Path(second) if second else None)
    except PermissionError:
        sys.exit(f"User {os.getuid()} may not write to {sys.argv[2]}: change the owner of that folder, or `user` in compose.yaml")
    if sys.argv[3:]:
        library.update(settle=False)
        return None
    seconds = max(1, int(os.environ.get("WATCH_SECONDS", "60")))
    log.info("watching, every %d seconds", seconds)
    while True:
        try:
            waiting = library.update()
        except OSError as error:
            log.error("cannot read or write: %s", error)
            waiting = 0
        # A picture is taken once it stayed the same for a moment, so never while it is still being copied.
        time.sleep(min(5, seconds) if waiting else seconds)


if __name__ == "__main__":
    try:
        main()
    except KeyboardInterrupt:
        pass
