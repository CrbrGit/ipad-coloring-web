"""Tests the program that makes the drawings, inside its container: scripts/test.sh container"""
import importlib.util
import json
import logging
import pathlib
import random
import tempfile
import unittest
import unittest.mock
import zlib

from PIL import Image, ImageDraw

PROGRAM = pathlib.Path("/app/prepare.py")
spec = importlib.util.spec_from_file_location("prepare", PROGRAM)
prepare = importlib.util.module_from_spec(spec)
spec.loader.exec_module(prepare)
logging.disable()


class LibraryTest(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.input, self.output = pathlib.Path(folder.name, "in"), pathlib.Path(folder.name, "out")
        self.input.mkdir()

    def picture(self, name, colour="red", size=(1000, 700), plain=False, **options):
        path = self.input / name
        path.parent.mkdir(parents=True, exist_ok=True)
        # Colourful enough to be worth colouring in, and different for each colour name and size.
        image, chance = Image.new("RGB", size, colour), random.Random(f"{colour}{size}")
        draw = ImageDraw.Draw(image)
        for _ in range(90):
            x, y, r = chance.randrange(size[0]), chance.randrange(size[1]), chance.randrange(30, 90) * size[0] // 1000
            draw.ellipse((x - r, y - r, x + r, y + r), fill=tuple(chance.randrange(256) for _ in range(3)))
        if plain:
            image = Image.new("RGB", size, colour)
        image.save(path, **options)
        return path

    def run_once(self, settle=False):
        waiting = prepare.Library(self.input, self.output).update(settle)
        return waiting, json.loads((self.output / "catalog.json").read_text())["pictures"]

    def outputs(self):
        names = [p.stem.rsplit("-", 1) for p in (self.output / "drawings").iterdir()]
        self.assertTrue(len({name for name, _ in names}) == len(names))
        return sorted({name for name, _ in names}), sorted(p.stem for p in (self.output / "thumbs").iterdir())

    def test_folders_and_names(self):
        self.picture("Animaux/Red_fox.jpg")
        self.picture("Family/Summer 2024/Beach.png", "blue")
        self.picture("IMG_1234.jpg", "green")
        self.picture("Family/.hidden.jpg", "white")
        self.picture("Family/@eaDir/Beach.jpg", "white")
        _, entries = self.run_once()
        self.assertEqual({(e["category"], e["title"].get("en")) for e in entries}, {("animals", "Red fox"), ("Family", "Beach"), ("", None)})
        ids = sorted(e["id"] for e in entries)
        self.assertEqual(self.outputs(), (ids, ids))

    def test_details(self):
        path = self.picture("Art/Wave.jpg")
        path.with_suffix(".json").write_text(json.dumps({"title": {"fr": "La Vague", "de": "x"}, "author": " Someone\n", "license": "CC0", "other": 1}))
        _, [entry] = self.run_once()
        self.assertEqual((entry["title"], entry["author"], entry["license"]), ({"en": "Wave", "fr": "La Vague"}, "Someone", "CC0"))
        self.assertNotIn("other", entry)
        path.with_suffix(".json").write_text("[broken")
        self.assertEqual(self.run_once()[1][0]["title"], {"en": "Wave"})

    def test_no_metadata_turned_and_smaller(self):
        exif = Image.Exif()
        exif[0x0112] = 6
        exif[0x010E] = "SECRET-PLACE"
        self.picture("Nature/Big.jpg", size=(4000, 3000), exif=exif, comment=b"SECRET-PLACE")
        _, [entry] = self.run_once()
        self.assertEqual((entry["width"], entry["height"]), (768, 1024))
        path = self.output / "thumbs" / f"{entry['id']}.jpg"
        self.assertNotIn(b"SECRET", path.read_bytes())
        with Image.open(path) as image:
            self.assertFalse(image.getexif())
            self.assertEqual(image.size, (384, 512))
        [path] = (self.output / "drawings").iterdir()
        drawing = json.loads(zlib.decompress(path.read_bytes()))
        self.assertEqual(path.name, f"{entry['id']}-{entry['level']}.bin")
        self.assertEqual((drawing["level"], drawing["width"], drawing["height"], len(drawing["areas"])), (entry["level"], 3072, 4096, entry["areas"]))
        self.assertNotIn("like", entry)

    def test_unsuitable_pictures_are_left_out_unless_wanted(self):
        path = self.picture("Nature/Fog.jpg", plain=True)
        self.picture("Nature/Balls.jpg", "blue")
        self.assertEqual([e["title"]["en"] for e in self.run_once()[1]], ["Balls"])
        # Remembered, not tried again.
        with unittest.mock.patch.object(prepare, "converted", side_effect=AssertionError):
            path.rename(self.input / "Nature/Mist.jpg")
            self.assertEqual(len(self.run_once()[1]), 1)
        (self.input / "Nature/Mist.json").write_text('{"coloring": true}')
        entries = self.run_once()[1]
        self.assertEqual({e["title"]["en"] for e in entries}, {"Balls", "Mist"})
        self.assertFalse(any("wanted" in e for e in entries))

    def test_problems_do_not_stop_the_others(self):
        (self.input / "broken.jpg").write_bytes(b"no picture")
        whole = self.picture("cut.jpg", size=(1600, 1200), quality=95).read_bytes()
        (self.input / "cut.jpg").write_bytes(whole[: len(whole) // 2])
        self.picture("small.jpg", size=(300, 200))
        self.picture("narrow.jpg", size=(4000, 900))
        self.picture("good.jpg", "blue")
        self.assertEqual([e["title"]["en"] for e in self.run_once()[1]], ["good"])
        # Replaced by a good one: tried again.
        self.picture("broken.jpg", "yellow")
        self.assertEqual({e["title"]["en"] for e in self.run_once()[1]}, {"good", "broken"})

    def test_rename_copy_and_remove(self):
        path = self.picture("Nature/One.jpg")
        self.picture("Nature/Two.jpg", "blue")
        first = {e["title"]["en"]: e["id"] for e in self.run_once()[1]}
        path.rename(self.input / "Better name.jpg")
        second = {e["title"]["en"]: e["id"] for e in self.run_once()[1]}
        self.assertEqual(second, {"Better name": first["One"], "Two": first["Two"]})
        (self.input / "Same again.jpg").write_bytes((self.input / "Better name.jpg").read_bytes())
        self.assertEqual(len(self.run_once()[1]), 2)
        (self.input / "Nature/Two.jpg").unlink()
        self.assertEqual({e["id"] for e in self.run_once()[1]}, {first["One"]})
        self.assertEqual(self.outputs(), ([first["One"]], [first["One"]]))

    def test_newest_first(self):
        def titles(at):
            with unittest.mock.patch.object(prepare.time, "time", return_value=at):
                return [e["title"]["en"] for e in self.run_once()[1]]
        self.picture("Nature/B.jpg", "red")
        self.picture("Animals/C.jpg", "blue")
        titles(1000)
        # As written by the version that did not record the time.
        state = self.output / ".state.json"
        old = json.loads(state.read_text())
        for picture in old["pictures"].values():
            del picture["added"]
        state.write_text(json.dumps(old))
        self.assertEqual(titles(2000), ["C", "B"])
        self.picture("Nature/Z.jpg", "green")
        self.picture("Nature/Y.jpg", "yellow")
        self.assertEqual(titles(3000), ["Y", "Z", "C", "B"])
        self.picture("Space/X.jpg", "white")
        (self.input / "Nature/Z.jpg").rename(self.input / "Nature/A.jpg")
        self.assertEqual(titles(4000), ["X", "A", "Y", "C", "B"])
        self.assertNotIn("added", (self.output / "catalog.json").read_text())

    def test_line_drawings(self):
        def page(name, boxes):
            image = Image.new("RGB", (1000, 800), "white")
            draw = ImageDraw.Draw(image)
            for i in range(boxes):
                x, y = 60 + i % 6 * 150, 60 + i // 6 * 170
                draw.rectangle((x, y, x + 120, y + 130), outline="black", width=4)
            (self.input / "Nature").mkdir(exist_ok=True)
            image.save(self.input / "Nature" / name)
        page("Boxes.png", 20)
        page("Nearly empty.png", 3)
        [entry] = self.run_once()[1]
        self.assertEqual((entry["title"]["en"], entry["level"], entry["areas"], entry["width"], entry["height"]), ("Boxes", 0, 21, 2048, 1638))
        self.assertEqual([p.name for p in (self.output / "drawings").iterdir()], [f"{entry['id']}-0.bin"])
        drawing = json.loads(zlib.decompress((self.output / "drawings" / f"{entry['id']}-0.bin").read_bytes()))
        self.assertEqual((drawing["level"], len(drawing["areas"]), len(drawing["ink"])), (0, 21, 40))
        before = (self.output / "drawings" / f"{entry['id']}-0.bin").stat().st_mtime_ns
        (self.input / "Nature/Boxes.png").rename(self.input / "Nature/Squares.png")
        self.assertEqual(self.run_once()[1][0]["title"]["en"], "Squares")
        self.assertEqual((self.output / "drawings" / f"{entry['id']}-0.bin").stat().st_mtime_ns, before)

    def test_what_suits(self):
        def why(**facts):
            return prepare.suits(2, {"like": 0.8, "shapes": 0.9, "spread": 30, "areas": 100, "colours": 30, "tiny": 0.3} | facts)
        self.assertEqual(why(), "")
        self.assertIn("tiny", why(tiny=0.7))
        self.assertIn("recognise", why(like=0.7))
        self.assertIn("recognise", why(shapes=0.8))
        self.assertIn("hardly", why(colours=5))
        self.assertIn("hardly", why(areas=20))
        self.assertIn("same colour", why(spread=5))

    def test_a_new_edition_makes_everything_again(self):
        self.picture("Nature/One.jpg")
        [entry] = self.run_once()[1]
        path = self.output / "drawings" / f"{entry['id']}-{entry['level']}.bin"
        drawing = path.read_bytes()
        path.write_bytes(b"old")
        self.run_once()
        self.assertEqual(path.read_bytes(), b"old")
        with unittest.mock.patch.object(prepare, "EDITION", prepare.EDITION + 1):
            self.assertEqual(len(self.run_once()[1]), 1)
        self.assertEqual(path.read_bytes(), drawing)
        # A drawing at another level, as earlier editions had them.
        path.with_name(f"{entry['id']}-9.bin").write_bytes(b"old")
        self.run_once()
        self.assertEqual(list(path.parent.iterdir()), [path])

    def test_an_empty_folder_removes_nothing(self):
        path = self.picture("One.jpg")
        self.run_once()
        path.unlink()
        self.assertEqual(len(self.run_once()[1]), 1)

    def test_list_of_pictures_left_out(self):
        second = self.input.with_name("second")
        second.mkdir()
        self.picture("Nature/One.jpg")
        self.picture("../second/Nature/Two.jpg", "blue")
        self.picture("../second/Nature/Three.jpg", "green")

        def run():
            prepare.Library(self.input, self.output, second).update(False)
            return {e["title"]["en"]: e["id"] for e in json.loads((self.output / "catalog.json").read_text())["pictures"]}
        first = run()
        self.assertEqual(set(first), {"One", "Two", "Three"})
        (second / "left-out.txt").write_text(f"{first['One']}  Nature/One\n\n{first['Two']}\n")
        self.assertEqual(run(), {"Three": first["Three"]})
        self.assertEqual(self.outputs(), ([first["Three"]], [first["Three"]]))
        # Taken off the list again.
        (second / "left-out.txt").write_text(f"{first['Two']}\n")
        self.assertEqual(run(), {"One": first["One"], "Three": first["Three"]})

    def test_second_folder(self):
        second = self.input.with_name("second")
        second.mkdir()
        def run():
            prepare.Library(self.input, self.output, second).update(False)
            return {(e["category"], e["title"]["en"], e["title"].get("fr")) for e in json.loads((self.output / "catalog.json").read_text())["pictures"]}
        self.picture("Animals/Fox.jpg")
        self.assertEqual(run(), {("animals", "Fox", None)}, "an empty second folder disturbs nothing")
        # The same path in both folders: two pictures.
        self.picture("../second/Animals/Fox.jpg", "blue").with_suffix(".json").write_text('{"title": {"fr": "Renard"}}')
        self.picture("../second/Animals/Owl.jpg", "green")
        both = {("animals", "Fox", None), ("animals", "Fox", "Renard"), ("animals", "Owl", None)}
        self.assertEqual(run(), both)
        (second / "Animals/Owl.jpg").unlink()
        self.assertEqual(run(), both - {("animals", "Owl", None)})
        second.rename(second.with_name("away"))
        second.mkdir()
        self.assertEqual(run(), both - {("animals", "Owl", None)}, "not mounted: nothing is removed")

    def test_waits_while_a_file_is_copied(self):
        library = prepare.Library(self.input, self.output)
        path = self.picture("One.jpg")
        self.assertEqual(library.update(), 1)
        self.picture("One.jpg", size=(1200, 700))
        self.assertEqual(library.update(), 1)
        self.assertEqual(library.update(), 0)
        self.assertEqual(len(json.loads((self.output / "catalog.json").read_text())["pictures"]), 1)
        before = (self.output / "catalog.json").stat().st_mtime_ns
        library.update()
        self.assertEqual((self.output / "catalog.json").stat().st_mtime_ns, before)
        self.assertTrue(path.exists())


if __name__ == "__main__":
    unittest.main()
