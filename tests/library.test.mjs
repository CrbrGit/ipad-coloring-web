// The library that library/prepare.py makes on the server, with thousands of pictures; own pictures; backup.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { catalog, onPage, picturesShown, samples, saved, start, stored, visit } from "./browser.mjs";

const [SAMPLE] = catalog, { id: sample } = SAMPLE;
const id = (n) => `p-${n.toString(16).padStart(16, "0")}`;
const entry = (n) => ({ id: id(n), version: "0123456789", category: ["nature", "animals", "Family", ""][n % 4], title: n % 10 ? { en: `Picture ${n}` } : {}, level: SAMPLE.level, areas: 20, author: "Somebody", license: "CC0", source: "https://example.org/" });
const THUMB = readFileSync(new URL(`thumbs/${sample}.jpg`, samples)), DRAWING = readFileSync(new URL(`drawings/${sample}-${SAMPLE.level}.bin`, samples));
/** Answers like a server with these pictures. */
const library = (entries) => (name) => {
  if (name === "catalog.json") return JSON.stringify({ format: 1, pictures: entries });
  const wanted = name.match(/p-[0-9a-f]{16}/)?.[0];
  return entries.some((e) => e.id === wanted) ? (name.startsWith("thumbs/") ? THUMB : name.endsWith(`-${SAMPLE.level}.bin`) ? DRAWING : undefined) : undefined;
};
const settled = async (page) => { await page.click("#tab-settings"); await page.waitForSelector('#offline-status[data-ready="true"]', { timeout: 80_000 }); };

test("3,000 pictures: small ones and the next drawings on the device, the rest on demand", { timeout: 150_000 }, async (t) => {
  const { page, server, problems, elsewhere, shot } = await visit(t, { library: library(Array.from({ length: 3000 }, (_, n) => entry(n))), scale: 1 });
  await page.waitForSelector('.chips [data-value="Family"]');
  assert.equal(await page.locator(".grid .card").count(), 60, "only the first cards are created");
  await settled(page);
  const kept = await page.evaluate(async () => { const names = await caches.keys(), count = async (start) => (await (await caches.open(names.find((n) => n.startsWith(start)))).keys()).map((r) => r.url); return { drawings: await count("coloring-pictures"), library: (await count("coloring-library")).length }; });
  assert.deepEqual([kept.library, kept.drawings.length], [3001, 51]);
  t.diagnostic(await page.textContent("#offline-status"));
  await page.click("#tab-drawings");
  await page.click('.chips [data-value="Family"]');
  await picturesShown(page);
  await shot("library-family");
  const away = await page.locator(".grid .card:has(.away)").last().getAttribute("data-picture");
  await start(page, away);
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
  await start(page, id(1));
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
  const level = Number(await page.getAttribute("#level", "data-level"));
  assert.deepEqual(await page.evaluate(async () => { const { store } = await import("./js/store.js"), [{ id }] = await store.photos(); return Object.keys((await store.photo(id)).drawings); }), [String(level)], "one drawing");
  await page.click("#mode-free"); await page.click("#start");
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
  assert.deepEqual([after.steps, after.picture, after.level, after.mode, after.small], [before.steps, photo, level, "free", before.small]);
  await page.click(`[data-picture="${photo}"]`);
  await page.click("#continue");
  await onPage(page);
  assert.deepEqual([problems, elsewhere], [[], []]);
});

test("without any picture: says so, tries again, and own pictures work meanwhile", async (t) => {
  let there = false;
  const real = library([entry(1)]);
  const { page, shot } = await visit(t, { library: (name) => (there ? real(name) : undefined), language: "fr-FR" });
  await page.waitForSelector("#try-again");
  assert.match(await page.textContent("#no-pictures"), /n'ont pas pu être chargées/);
  assert.equal(await page.locator("#daily, .chips").count(), 0);
  await shot("no-pictures");
  await page.click("#tab-photos");
  await page.waitForSelector("#photo-file", { state: "attached" });
  await page.click("#tab-drawings");
  there = true;
  await page.click("#try-again");
  await page.waitForSelector(`[data-picture="${id(1)}"]`);
  await page.waitForSelector("#daily");
});

test("an own picture from the version with three drawings each still opens", async (t) => {
  const { page, problems } = await visit(t);
  const drawings = [1, 2, 3].map((level) => { const p = catalog.find((c) => c.level === level); return [level, `library/drawings/${p.id}-${level}.bin`]; });
  await page.evaluate(async ({ drawings, thumb }) => {
    const { store } = await import("./js/store.js"), bytes = (url) => fetch(url).then((r) => r.arrayBuffer()), all = {};
    for (const [level, url] of drawings) all[level] = await bytes(url);
    await store.addPhoto({ id: "my-old", addedAt: Date.now(), thumb: new Blob([await bytes(thumb)]), drawings: all });
  }, { drawings, thumb: `library/thumbs/${sample}.jpg` });
  await page.click("#tab-photos");
  await start(page, "my-old");
  assert.equal((await saved(page)).level, 2);
  assert.deepEqual(problems, []);
});

test("files that are too large or no drawings are refused, and too many requests end the asking", async (t) => {
  const real = library(Array.from({ length: 200 }, (_, n) => entry(n))), answers = { large: Buffer.concat([DRAWING, Buffer.alloc(1_000_000)]), page: "<html>" };
  let answer;
  const { page, server, problems } = await visit(t, { library: (name) => (answer && name.startsWith("drawings/") ? answers[answer] : real(name)), scale: 1 });
  await settled(page);
  const drawings = () => page.evaluate(async () => (await (await caches.open((await caches.keys()).find((n) => n.startsWith("coloring-pictures")))).keys()).length), before = await drawings();
  await page.click("#tab-drawings");
  for (answer of ["large", "page"]) {
    await page.click(".grid .card:has(.away) >> nth=0");
    await page.waitForSelector(".box[open]");
    assert.match(await page.textContent(".box"), /not saved on this device/);
    await page.click('.box [data-answer="true"]');
  }
  assert.equal(await drawings(), before, "nothing of it is kept");
  answer = undefined;
  await page.click(".grid .card:has(.away) >> nth=0");
  await page.waitForSelector("#start");
  // From now on: come back later. The few files under way are the last ones asked for.
  await page.evaluate(async () => { for (const name of await caches.keys()) if (name.startsWith("coloring-pictures")) await caches.delete(name); });
  server.state.busy = true;
  server.asked.length = 0;
  await page.reload();
  await page.click("#tab-settings");
  await page.waitForFunction(() => /Not all drawings/.test(document.querySelector("#offline-status")?.textContent));
  const asked = server.asked.filter((name) => name.startsWith("library/drawings/")).length;
  assert.ok(asked >= 1 && asked <= 8, `${asked} asked for`);
  assert.deepEqual(problems.filter((p) => !/load|429/i.test(p)), []);
});
