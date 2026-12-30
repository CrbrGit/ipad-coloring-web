// The library that library/prepare.py makes on the server, with thousands of pictures; own pictures; backup.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { onPage, picturesShown, saved, site, start, stored, visit } from "./browser.mjs";

const catalog = JSON.parse(readFileSync(`${site}data/catalog.json`)), [{ id: sample }] = catalog;
const id = (n) => `p-${n.toString(16).padStart(16, "0")}`;
const entry = (n) => ({ id: id(n), version: "0123456789", category: ["nature", "animals", "Family", ""][n % 4], title: n % 10 ? { en: `Picture ${n}` } : {}, areas: [10, 20, 30], author: "Somebody", license: "CC0", source: "https://example.org/" });
const THUMB = readFileSync(`${site}thumbs/${sample}.jpg`), DRAWINGS = [1, 2, 3].map((l) => readFileSync(`${site}drawings/${sample}-${l}.bin`));
/** Answers like a server with these pictures. */
const library = (entries) => (name) => {
  if (name === "catalog.json") return JSON.stringify({ format: 1, pictures: entries });
  const wanted = name.match(/p-[0-9a-f]{16}/)?.[0];
  return entries.some((e) => e.id === wanted) ? (name.startsWith("thumbs/") ? THUMB : DRAWINGS[Number(name.match(/-(\d)\.bin$/)[1]) - 1]) : undefined;
};
const settled = async (page) => { await page.click("#tab-settings"); await page.waitForSelector('#offline-status[data-ready="true"]', { timeout: 80_000 }); };

test("3,000 pictures: small ones and the next drawings on the device, the rest on demand", { timeout: 150_000 }, async (t) => {
  const { page, server, problems, elsewhere, shot } = await visit(t, { library: library(Array.from({ length: 3000 }, (_, n) => entry(n))), scale: 1 });
  await page.waitForSelector('.chips [data-value="Family"]');
  assert.equal(await page.locator(".grid .card").count(), 60, "only the first cards are created");
  await settled(page);
  const kept = await page.evaluate(async () => { const names = await caches.keys(), count = async (start) => (await (await caches.open(names.find((n) => n.startsWith(start)))).keys()).map((r) => r.url); return { drawings: await count("coloring-pictures"), library: (await count("coloring-library")).length }; });
  assert.deepEqual([kept.library, kept.drawings.length], [3001, 51 * 3]);
  t.diagnostic(await page.textContent("#offline-status"));
  await page.click("#tab-drawings");
  await page.click('.chips [data-value="Family"]');
  await picturesShown(page);
  await shot("library-family");
  const away = await page.locator(".grid .card:has(.away)").last().getAttribute("data-picture");
  await start(page, away, 1);
  await page.click("#back");
  await page.waitForSelector(`[data-continue="${away}"]`);
  await settled(page);
  await server.stop();
  await page.reload();
  await page.click(`[data-continue="${away}"]`);
  await onPage(page);
  await page.click("#back");
  await page.locator(".grid .card:has(.away)").first().click();
  await page.waitForSelector(".box[open]");
  assert.deepEqual([problems.filter((p) => !/load|access control|connect/i.test(p)), elsewhere], [[], []]);
});

test("a picture removed or changed on the server does not disturb a drawing in progress", async (t) => {
  const { page, server, problems } = await visit(t, { library: library([entry(1), entry(2)]) });
  await start(page, id(1), 1);
  await page.click("#back");
  await settled(page);
  server.state.library = library([entry(2), entry(3)]);
  await page.reload();
  await page.waitForSelector(`.grid [data-picture="${id(3)}"]`);
  assert.equal(await page.locator(`.grid [data-picture="${id(1)}"]`).count(), 0);
  await page.click(`[data-continue="${id(1)}"]`);
  await onPage(page);
  assert.equal((await saved(page)).picture, id(1));
  assert.deepEqual(problems, []);
});

test("an own picture becomes a drawing, and a backup brings everything to another device", async (t) => {
  const { page, problems, elsewhere, shot } = await visit(t);
  await page.click("#tab-photos");
  await page.setInputFiles("#photo-file", { name: "photo.jpg", mimeType: "image/jpeg", buffer: readFileSync(new URL("photo.jpg", import.meta.url)) });
  await page.waitForSelector("#use-picture");
  const begin = Date.now();
  await page.click("#use-picture");
  await page.waitForSelector("#start", { timeout: 40_000 });
  t.diagnostic(`drawn in ${Date.now() - begin} ms, ${await page.textContent("#amount")}`);
  await shot("own-setup");
  await page.click("#level-2"); await page.click("#mode-free"); await page.click("#start");
  await onPage(page);
  await page.mouse.click(500, 400);
  await page.waitForTimeout(500);
  await page.click("#back");
  await page.waitForSelector(".own .card progress");
  await shot("own-pictures");
  const [photo] = await stored(page, "photos").then((all) => all.map((p) => p.id)), before = await saved(page);
  assert.equal(before.steps.length, 1);
  await page.click("#tab-settings");
  await page.click("#create-backup");
  const [download] = await Promise.all([page.waitForEvent("download"), page.click("#save-backup")]), file = await download.path();
  assert.match(download.suggestedFilename(), /^coloring-\d{4}-\d\d-\d\d\.json$/);
  const text = readFileSync(file);
  // Another device: the same page after everything was deleted.
  await page.evaluate(() => new Promise((resolve, reject) => { const r = indexedDB.open("coloring"); r.onsuccess = () => { const names = [...r.result.objectStoreNames], x = r.result.transaction(names, "readwrite"); for (const n of names) x.objectStore(n).clear(); x.oncomplete = () => { r.result.close(); resolve(); }; }; r.onerror = reject; }));
  await page.reload();
  await page.click("#tab-settings");
  await page.setInputFiles("#backup-file", { name: "wrong.json", mimeType: "application/json", buffer: Buffer.from('{"format":"jigsaw-backup","version":1}') });
  await page.click('[data-answer="true"]');
  await page.setInputFiles("#backup-file", { name: "backup.json", mimeType: "application/json", buffer: text });
  await page.click('.box [data-answer="true"]');
  await page.waitForTimeout(800);
  await page.click('.box [data-answer="true"]');
  await page.click("#tab-photos");
  await page.waitForSelector(`[data-picture="${photo}"]`);
  const after = await saved(page);
  assert.deepEqual([after.steps, after.picture, after.level, after.mode, after.small], [before.steps, photo, 2, "free", before.small]);
  await page.click(`[data-picture="${photo}"]`);
  await page.click("#continue");
  await onPage(page);
  assert.deepEqual([problems, elsewhere], [[], []]);
});
