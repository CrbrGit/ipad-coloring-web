import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { dailyQueue, nextDaily } from "../site/js/days.js";
import { checkedDrawing, Game } from "../site/js/game.js";
import { pack, unpack } from "../site/js/drawing.js";
import { Treatment } from "../site/js/treatment.js";
import { photo } from "./drawings.mjs";

const { drawing } = new Treatment(photo()).draw();
const start = (mode) => Game.create({ picture: "p-1", drawing: structuredClone(drawing), mode });
const again = (game) => new Game(JSON.parse(JSON.stringify(game)));

test("by numbers: only the right colour fills, each area once, until all are done", () => {
  const game = start("numbers"), [[first]] = drawing.areas, wrong = (first + 1) % drawing.palette.length;
  assert.equal(game.fill(0, wrong), false);
  assert.equal(game.filled, 0);
  assert.equal(game.fill(0, first), true);
  assert.equal(game.fill(0, first), false);
  assert.equal(game.fill(9999, 0), false);
  assert.equal(game.paint(1, "#ff0000"), false, "no free colours here");
  assert.deepEqual([again(game).filled, again(game).colours[0]], [1, drawing.palette[first]]);
  for (let number = game.nextColour(); number !== null; number = game.nextColour(number)) {
    assert.ok(!game.isComplete);
    for (let area; (area = game.hint(number)) !== null;) assert.ok(game.fill(area, number));
  }
  assert.ok(game.isComplete && game.progress === 1);
  assert.equal(game.hints, drawing.areas.length - 1);
  assert.equal(game.history().length, drawing.areas.length);
  assert.ok(again(game).isComplete);
});

test("free: paint, repaint, erase, undo and redo", () => {
  const game = start("free");
  assert.ok(game.paint(0, "#ff0000") && game.paint(1, "#00ff00") && game.paint(0, "#0000ff"));
  assert.equal(game.paint(0, "#0000ff"), false, "already that colour");
  assert.deepEqual(game.history(), [[1, "#00ff00"], [0, "#0000ff"]]);
  assert.equal(game.undo(), 0);
  assert.equal(game.colours[0], "#ff0000");
  assert.equal(game.redo(), 0);
  assert.equal(game.colours[0], "#0000ff");
  game.paint(1, null);
  assert.deepEqual(game.history(), [[0, "#0000ff"]]);
  game.undo();
  assert.equal(game.colours[1], "#00ff00");
  game.paint(2, "#123456");
  assert.equal(game.redo(), null, "a new step ends what could be redone");
  assert.deepEqual(again(game).colours, game.colours);
  assert.ok(!game.isComplete);
  while (game.undo() !== null);
  assert.equal(game.filled, 0);
});

test("damaged or foreign data is refused", () => {
  const plain = JSON.parse(JSON.stringify(start("numbers")));
  for (const change of [{ steps: [0, 0] }, { steps: [99999] }, { steps: [-1] }, { mode: "other" }, { version: 2 }, { hints: -1 }, { seconds: "1" }, { picture: "" }]) assert.throws(() => new Game({ ...plain, ...change }), /Not a drawing/, JSON.stringify(change));
  for (const step of [[0, "red"], [0, "url(x)"], [99999, "#000000"], 3]) assert.throws(() => new Game({ ...plain, mode: "free", steps: [step] }), /Not a drawing/);
  for (const change of [{ format: 2 }, { palette: ["javascript:"] }, { width: 1e9 }, { lines: [[1]] }, { areas: [] }, { areas: [[0, [[99999]], [1, 1, 1]]] }, { areas: [[0, [[0]], []]] }]) assert.throws(() => checkedDrawing({ ...drawing, ...change }), /Not a drawing/, JSON.stringify(change));
  assert.throws(() => checkedDrawing(null));
});

test("a file holds the drawing unchanged and is small", async () => {
  const bytes = await pack(drawing);
  assert.deepEqual(await unpack(bytes), drawing);
  assert.ok(bytes.length < 60_000, `${bytes.length} bytes`);
  await assert.rejects(unpack(new Uint8Array(100)));
});

test("the drawing of the day stays, prefers new pictures, and is planned ahead", () => {
  const pictures = Array.from({ length: 20 }, (_, i) => `p-${i}`);
  const one = nextDaily(null, { day: 10, pictures, finished: [], seed: 1 });
  assert.equal(nextDaily(one, { day: 10, pictures: [...pictures, "new"], finished: [], seed: 2 }), one);
  assert.equal(nextDaily(one, { day: 11, pictures: [...pictures, "new"], finished: [], seed: 2 }).picture, "new");
  const queue = dailyQueue(one, { pictures: [...pictures, "new"], finished: ["p-3"], seed: 3, length: 50 });
  assert.equal(queue[0], "new");
  assert.equal(queue.length, 20);
  assert.ok(queue.indexOf("p-3") >= 18 || one.picture === "p-3");
});

test("the app takes pictures from one fixed place, and the page allows no other", async () => {
  const { LIBRARY } = await import("../site/js/addresses.js");
  assert.equal(LIBRARY, "https://crbrgit.github.io/ipad-coloring-pictures/");
  const policy = readFileSync(new URL("../site/index.html", import.meta.url), "utf8").match(/Content-Security-Policy" content="([^"]+)"/)[1];
  assert.ok(policy.split("; ").includes(`connect-src 'self' ${LIBRARY}`));
});
