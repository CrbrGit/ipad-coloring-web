import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { inflateSync } from "node:zlib";
import { miniature, Treatment, UNITS } from "../site/js/treatment.js";
import { check, photo } from "./drawings.mjs";

for (const [name, picture] of [["landscape", photo()], ["upright", photo(480, 1024)], ["odd size", photo(333, 251)], ["very noisy", photo(640, 480, 120)]]) {
  test(`${name}: complete at every level, and more to do at higher ones`, () => {
    const treatment = new Treatment(picture), counts = [];
    for (const level of [1, 2, 3]) {
      const { drawing } = treatment.draw(level);
      check(drawing);
      assert.deepEqual([drawing.format, drawing.level, drawing.width, drawing.height], [1, level, picture.width * UNITS, picture.height * UNITS]);
      counts.push(drawing.areas.length);
    }
    assert.ok(counts[0] <= counts[1] && counts[1] <= counts[2] && counts[2] >= 5, counts.join());
  });
}

test("one colour only is one area", () => {
  const data = new Uint8Array(200 * 200 * 4).fill(90), { drawing } = new Treatment({ data, width: 200, height: 200 }).draw(2);
  check(drawing);
  assert.equal(drawing.areas.length, 1);
});

test("the order in which the levels are drawn does not matter", () => {
  const picture = photo(), a = new Treatment(picture), b = new Treatment(picture), up = [1, 2, 3].map((l) => a.draw(l)), down = [3, 2, 1].map((l) => b.draw(l)).reverse();
  assert.deepEqual(up.map((r) => r.drawing), down.map((r) => r.drawing));
});

test("the small picture has the drawing's colours", () => {
  const picture = photo(), small = miniature(new Treatment(picture).draw(2), picture.width, picture.height);
  assert.deepEqual([small.width, small.height, small.data.length], [320, 240, 320 * 240 * 4]);
  const at = (x, y) => [...small.data.slice((y * 320 + x) * 4, (y * 320 + x) * 4 + 3)];
  const [sunR, , sunB] = at(64, 48), [skyR, , skyB] = at(200, 20);
  assert.ok(sunR > sunB + 100 && skyB > skyR + 40);
});

test("the drawings that are part of the app are complete", () => {
  const folder = new URL("../site/drawings/", import.meta.url), files = readdirSync(folder);
  const catalog = JSON.parse(readFileSync(new URL("../site/data/catalog.json", import.meta.url)));
  assert.equal(files.length, catalog.length * 3);
  for (const { id, areas, title, author, license, source } of catalog) {
    assert.ok(title.en && title.fr && author && license && source, id);
    for (const level of [1, 2, 3]) {
      const drawing = JSON.parse(inflateSync(readFileSync(new URL(`${id}-${level}.bin`, folder))));
      check(drawing);
      assert.equal(drawing.areas.length, areas[level - 1]);
    }
  }
});
