import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { inflateSync } from "node:zlib";
import { checkedDrawing, Game } from "../site/js/game.js";
import { isLineDrawing, lineDrawing, miniature, Treatment, UNITS } from "../site/js/treatment.js";
import { check, page, photo } from "./drawings.mjs";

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

test("a line drawing is recognised, a photo is not", () => {
  assert.ok(isLineDrawing(page()));
  assert.ok(!isLineDrawing(photo()));
  assert.ok(!isLineDrawing(photo(640, 480, 0)));
});
test("a line drawing: closed areas, small gaps closed, its lines kept", () => {
  const { drawing, facts, small } = lineDrawing(page());
  check(drawing);
  // Wall, roof, two halves of the window, door, sun, seven boards of the fence, and the rest.
  assert.equal(facts.areas, 14);
  assert.equal(drawing.areas.length, 14);
  assert.ok(checkedDrawing(drawing));
  assert.ok(drawing.ink.length >= 14);
  // Corners stay corners: next to a sharp turn the parts are short, since the curve cuts them off up to their middle.
  for (const line of drawing.ink) for (let i = 4; i < line.length; i += 2) {
    const [a, b, c, d] = line.slice(i - 2, i + 2);
    if (i > 4 && Math.abs(Math.atan2(a * d - b * c, a * c + b * d)) > 0.35) assert.ok(Math.min(Math.hypot(a, b), Math.hypot(c, d)) <= 26 && Math.max(Math.hypot(a, b), Math.hypot(c, d)) <= 26, `${[a, b, c, d]}`);
  }
  assert.deepEqual([small.width, small.height], [400, 300]);
  assert.throws(() => Game.create({ picture: "x", drawing, mode: "numbers" }));
  const game = Game.create({ picture: "x", drawing, mode: "free" });
  assert.ok(game.paint(3, "#ff0000"));
  assert.throws(() => lineDrawing({ data: new Uint8Array(400 * 300 * 4), width: 400, height: 300 }));
});
