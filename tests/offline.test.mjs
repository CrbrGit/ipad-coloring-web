import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { onPage, picturesShown, places, saved, site, start, version, visit } from "./browser.mjs";

const catalog = JSON.parse(readFileSync(`${site}data/catalog.json`)), [first, other] = catalog.map((p) => p.id);
const ready = async (page) => { await page.click("#tab-settings"); await page.waitForSelector('#offline-status[data-ready="true"]', { timeout: 60_000 }); };

test("everything works with the server switched off, in French", async (t) => {
  const { page, server, shot } = await visit(t, { language: "fr-FR", scale: 1 });
  await ready(page);
  await shot("settings-fr");
  await page.click("#tab-drawings");
  await start(page, first, 1);
  const { x, y } = (await places(page)).find((p) => p.colour === 0);
  await page.mouse.click(x, y);
  await page.waitForTimeout(400);
  const before = await saved(page);
  assert.equal(before.steps.length, 1);
  await server.stop();
  await assert.rejects(fetch(server.url));
  await page.reload();
  await page.waitForSelector(`[data-continue="${first}"]`);
  assert.ok(await picturesShown(page) > 3);
  await page.click(`[data-continue="${first}"]`);
  await onPage(page);
  assert.deepEqual((await saved(page)).steps, before.steps);
  await page.click("#back");
  // One that was never opened while online.
  await start(page, other, 3, "free");
  await page.click("#back");
  await page.waitForSelector(`[data-continue="${other}"]`);
});

test("a new version waits, then replaces the old one, keeps the drawings and leaves the jigsaw next door alone", async (t) => {
  const { page, server, problems } = await visit(t);
  await ready(page);
  const old = version(), next = "abcdef123456";
  await page.evaluate(() => caches.open(`jigsaw-web ${location.origin}/puzzle/ 1234`));
  server.changed["sw.js"] = readFileSync(`${site}sw.js`, "utf8").replace(old, next);
  await page.evaluate(async () => { await (await navigator.serviceWorker.getRegistration()).update(); });
  await page.waitForSelector(".banner button");
  assert.ok((await page.textContent("main")).includes(old), "the running version is shown");
  await Promise.all([page.waitForEvent("load"), page.click(".banner button")]);
  await page.waitForSelector("main");
  await ready(page);
  assert.ok((await page.textContent("main")).includes(next));
  const { names, drawings } = await page.evaluate(async () => { const all = await caches.keys(); return { names: all.map((n) => n.split(" ")[0]).sort(), drawings: (await (await caches.open(all.find((k) => k.startsWith("coloring-pictures")))).keys()).length }; });
  assert.deepEqual(names, ["coloring-library", "coloring-pictures", "coloring-web", "jigsaw-web"]);
  assert.equal(drawings, catalog.length * 3);
  assert.deepEqual(problems, []);
});

test("an outdated file is refused and the working version stays", async (t) => {
  const { page, server } = await visit(t);
  await ready(page);
  const old = readFileSync(`${site}style.css`, "utf8"), hash = (text) => createHash("sha256").update(text).digest("hex").slice(0, 12), worker = readFileSync(`${site}sw.js`, "utf8");
  server.changed["sw.js"] = worker.replace(version(), "abcdef123456").replace(`"style.css": "${hash(old)}"`, `"style.css": "${hash(`${old} `)}"`);
  const state = await page.evaluate(async () => {
    const registration = await navigator.serviceWorker.getRegistration(), found = new Promise((resolve) => registration.addEventListener("updatefound", () => resolve(registration.installing), { once: true }));
    await registration.update();
    const next = await found;
    while (next.state === "installing") await new Promise((resolve) => setTimeout(resolve, 50));
    return next.state;
  });
  assert.equal(state, "redundant");
  await page.reload();
  await ready(page);
  assert.ok((await page.textContent("main")).includes(version()));
});
