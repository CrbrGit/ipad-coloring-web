import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { inflateSync } from "node:zlib";
import { checkedDrawing, Game } from "../site/js/game.js";
import { isLineDrawing, levelOf, lineDrawing, miniature, Treatment, UNITS } from "../site/js/treatment.js";
import { check, page, photo } from "./drawings.mjs";

for (const [name, picture] of [["landscape", photo()], ["upright", photo(480, 1024)], ["odd size", photo(333, 251)], ["very noisy", photo(640, 480, 120)]]) {
  test(`${name}: complete, and the same each time`, () => {
    const { drawing, facts } = new Treatment(picture).draw();
    check(drawing);
    assert.deepEqual([drawing.format, drawing.level, drawing.width, drawing.height], [1, levelOf(drawing.palette.length), picture.width * UNITS, picture.height * UNITS]);
    assert.ok(drawing.areas.length >= 5 && facts.like > 0 && facts.like <= 1 && facts.shapes <= 1);
    assert.deepEqual(new Treatment(picture).draw().drawing, drawing);
  });
}

test("the difficulty follows from the colours", () => assert.deepEqual([1, 24, 25, 45, 46, 60].map(levelOf), [1, 1, 2, 2, 3, 3]));

test("one colour only is one area", () => {
  const data = new Uint8Array(200 * 200 * 4).fill(90), { drawing } = new Treatment({ data, width: 200, height: 200 }).draw();
  check(drawing);
  assert.equal(drawing.areas.length, 1);
});

/** Boxes of these colours on a wall that slowly gets darker. */
function boxes(colours, size = 60) {
  const width = 640, height = 480, data = new Uint8Array(width * height * 4);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const column = Math.floor(x / 80), row = Math.floor(y / 80), inside = x % 80 < size && y % 80 < size, box = row * 8 + column;
    data.set(inside && colours[box] ? colours[box] : [200 - x / 16, 200 - x / 16, 205 - x / 16], (y * width + x) * 4);
  }
  return { data, width, height };
}
test("nearly equal colours become one, a single different one stays", () => {
  // 40 greens that hardly differ, and one red.
  const colours = Array.from({ length: 40 }, (_, i) => [40 + i % 5 * 2, 130 + i % 7 * 2, 60 + i % 3 * 3]);
  colours[17] = [210, 30, 30];
  const { drawing } = new Treatment(boxes(colours)).draw(), at = drawing.palette.map((c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)));
  assert.equal(at.filter(([r, g, b]) => g > r + 30 && g > b + 30).length, 1, drawing.palette.join());
  assert.equal(at.filter(([r, g]) => r > g + 80).length, 1, drawing.palette.join());
  assert.ok(drawing.palette.length <= 5, drawing.palette.join());
});
test("small things that stand out are kept, a faint shade is not", () => {
  const strong = new Treatment(boxes(Array(40).fill([20, 30, 90]), 9)).draw(), faint = new Treatment(boxes(Array(40).fill([188, 188, 192]), 9)).draw();
  assert.ok(strong.drawing.areas.length > 40, `${strong.drawing.areas.length}`);
  assert.ok(faint.drawing.areas.length < 10, `${faint.drawing.areas.length}`);
});
test("the likeness is high for clear shapes and low where they get lost", () => {
  const clear = new Treatment(boxes(Array.from({ length: 48 }, (_, i) => [i % 2 * 200 + 20, 90, i % 3 * 100]))).draw().facts, data = new Uint8Array(640 * 480 * 4);
  // Lines too fine to colour in.
  for (let i = 0; i < 640 * 480; i++) data.fill((i % 640) % 6 < 3 ? 40 : 210, i * 4, i * 4 + 3);
  const lost = new Treatment({ data, width: 640, height: 480 }).draw().facts;
  assert.ok(clear.like > 0.85 && clear.shapes > 0.85, JSON.stringify(clear));
  assert.ok(lost.like < 0.7, JSON.stringify(lost));
});

test("the small picture has the drawing's colours", () => {
  const picture = photo(), small = miniature(new Treatment(picture).draw(), picture.width, picture.height);
  assert.deepEqual([small.width, small.height, small.data.length], [320, 240, 320 * 240 * 4]);
  const at = (x, y) => [...small.data.slice((y * 320 + x) * 4, (y * 320 + x) * 4 + 3)];
  const [sunR, , sunB] = at(64, 48), [skyR, , skyB] = at(200, 20);
  assert.ok(sunR > sunB + 100 && skyB > skyR + 40);
});

test("the sample drawings are complete", () => {
  const folder = new URL("library/drawings/", import.meta.url), files = readdirSync(folder);
  const catalog = JSON.parse(readFileSync(new URL("library/catalog.json", import.meta.url))).pictures;
  assert.equal(files.length, catalog.length);
  for (const { id, level, areas, title, author, license, source } of catalog) {
    assert.ok(title.en && title.fr && author && license && source, id);
    const drawing = JSON.parse(inflateSync(readFileSync(new URL(`${id}-${level}.bin`, folder))));
    check(drawing);
    assert.deepEqual([drawing.level, drawing.areas.length], [level, areas]);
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
