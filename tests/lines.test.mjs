// Line drawings: from the library and as an own picture.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { deflateSync } from "node:zlib";
import { lineDrawing } from "../site/js/treatment.js";
import { catalog, colourAt, onPage, picturesShown, places, samples, saved, visit } from "./browser.mjs";
import { page as drawn } from "./drawings.mjs";

/** An image file with these pixels. */
function png({ data, width, height }) {
  const table = Array.from({ length: 256 }, (_, n) => { for (let i = 0; i < 8; i++) n = n & 1 ? 0xedb88320 ^ n >>> 1 : n >>> 1; return n >>> 0; });
  const part = (name, content) => { const body = Buffer.concat([Buffer.from(name), content]), out = Buffer.alloc(body.length + 8); out.writeUInt32BE(content.length); body.copy(out, 4); out.writeUInt32BE((body.reduce((c, b) => table[(c ^ b) & 255] ^ c >>> 8, 0xffffffff) ^ 0xffffffff) >>> 0, body.length + 4); return out; };
  const head = Buffer.alloc(13), rows = Buffer.alloc(height * (width * 3 + 1));
  head.writeUInt32BE(width); head.writeUInt32BE(height, 4); head.set([8, 2], 8);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) for (let j = 0; j < 3; j++) rows[y * (width * 3 + 1) + 1 + x * 3 + j] = data[(y * width + x) * 4 + j];
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), part("IHDR", head), part("IDAT", deflateSync(rows)), part("IEND", Buffer.alloc(0))]);
}
const { drawing } = lineDrawing(drawn()), PAGE = "p-00000000000000aa", bin = deflateSync(JSON.stringify(drawing)), sheet = png(drawn());
// The small pictures of a library are always JPEG; which one does not matter here.
const THUMB = readFileSync(new URL(`thumbs/${catalog[0].id}.jpg`, samples));
const library = (name) => (name === "catalog.json" ? JSON.stringify({ format: 1, pictures: [{ id: PAGE, version: "0123456789", category: "cities", title: { en: "House" }, level: 0, areas: 14 }] })
  : name === `drawings/${PAGE}-0.bin` ? bin : name === `thumbs/${PAGE}.jpg` ? THUMB : undefined);
const near = (a, b) => [1, 3, 5].every((i) => Math.abs(parseInt(a.slice(i, i + 2), 16) - parseInt(b.slice(i, i + 2), 16)) <= 4);

test("a line drawing from the library: found by its category, coloured freely, kept with its lines", async (t) => {
  const { page, problems, shot } = await visit(t, { library, language: "fr-FR" });
  await page.click('.chips [data-value="*lines"]');
  assert.equal(await page.locator(".grid .card").count(), 1);
  await picturesShown(page);
  await page.click(`.grid [data-picture="${PAGE}"]`);
  await page.waitForSelector("#start");
  assert.equal(await page.locator("#mode-numbers").count(), 0, "nothing to choose");
  await shot("lines-setup");
  await page.click("#start");
  await onPage(page);
  assert.equal(await page.locator("#show-picture").count(), 0);
  const all = (await places(page)).sort((a, b) => b.room - a.room), at = all[2];
  await page.click('[data-colour="#17171a"]');
  await page.mouse.click(at.x, at.y);
  await page.waitForTimeout(500);
  assert.ok(near(await colourAt(page, at.x, at.y), "#17171a"));
  await page.click("#undo");
  await page.waitForTimeout(300);
  assert.ok(near(await colourAt(page, at.x, at.y), "#ffffff"));
  const colours = await page.$$eval(".pot[data-colour]", (pots) => pots.map((p) => p.dataset.colour));
  for (const [i, p] of all.entries()) { await page.click(`[data-colour="${colours[8 + i * 5]}"]`); await page.mouse.click(p.x, p.y); }
  await page.waitForTimeout(500);
  await shot("lines-page");
  assert.deepEqual([(await saved(page)).mode, (await saved(page)).level, (await saved(page)).steps.length], ["free", 0, 14]);
  await page.click("#finish");
  await page.waitForSelector("#done", { timeout: 15_000 });
  await shot("lines-finished");
  await page.click("#done");
  await page.click("#tab-finished");
  assert.match(await page.textContent(".grid .card small"), /Dessin au trait/);
  await page.click(`[data-finished="${PAGE}"]`);
  await page.waitForTimeout(500);
  await page.click("#watch");
  await page.waitForTimeout(6500);
  await shot("lines-details");
  assert.deepEqual(problems, []);
});

test("a colouring page as an own picture, and in a backup", async (t) => {
  const { page, problems, elsewhere } = await visit(t);
  await page.click("#tab-photos");
  await page.setInputFiles("#photo-file", { name: "page.png", mimeType: "image/png", buffer: sheet });
  await page.waitForSelector("#use-picture");
  const begin = Date.now();
  await page.click("#use-picture");
  await page.waitForSelector("#start", { timeout: 40_000 });
  t.diagnostic(`ready in ${Date.now() - begin} ms, ${await page.textContent("#amount")}`);
  assert.equal(await page.locator("#mode-numbers").count(), 0);
  const [photo] = await page.evaluate(async () => { const { store } = await import("./js/store.js"), [{ id }] = await store.photos(); return [{ id, levels: Object.keys((await store.photo(id)).drawings) }]; });
  assert.deepEqual(photo.levels, ["0"]);
  await page.click("#start");
  await onPage(page);
  await page.mouse.click(556, 200);
  await page.waitForTimeout(500);
  const restored = await page.evaluate(async () => {
    const { createBackup, readBackup } = await import("./js/backup.js"), backup = await readBackup(await createBackup());
    return { photos: backup.photos.map((p) => Object.keys(p.drawings)), games: backup.games.map((g) => [g.mode, g.level, g.steps.length]) };
  });
  assert.deepEqual(restored, { photos: [["0"]], games: [["free", 0, 1]] });
  assert.deepEqual([problems, elsewhere], [[], []]);
});
