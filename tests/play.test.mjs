import assert from "node:assert/strict";
import { test } from "node:test";
import { catalog, colourAt, onPage, picturesShown, places, saved, start, stored, visit } from "./browser.mjs";

const named = (name) => catalog.find((p) => p.title.en === name).id;
const PICTURE = named("Hallstatt in Autumn");
/** Where a hint brings its area, on a screen with the buttons above the page. */
const MIDDLE = [556, 399];
const near = (a, b) => [1, 3, 5].every((i) => Math.abs(parseInt(a.slice(i, i + 2), 16) - parseInt(b.slice(i, i + 2), 16)) <= 3);
const chosen = (page) => page.getAttribute('.pot[aria-checked="true"]', "data-number").then(Number);
const quiet = (page) => page.waitForTimeout(500);

test("by numbers: fill, refuse, change colour, save and continue", async (t) => {
  const { page, problems, elsewhere, shot } = await visit(t);
  await picturesShown(page);
  await shot("drawings");
  await page.click(`[data-picture="${PICTURE}"]`);
  await page.waitForSelector("#start");
  await shot("setup");
  assert.ok(["1", "2", "3"].includes(await page.getAttribute("#level", "data-level")), "difficulty announced");
  await page.click("#mode-numbers"); await page.click("#start");
  await onPage(page);
  await quiet(page);
  await shot("page");
  const all = await places(page), number = await chosen(page), large = all.filter((p) => p.room > 14), own = large.find((p) => p.colour === number), other = large.find((p) => p.colour !== number);
  await page.mouse.click(own.x, own.y);
  await quiet(page);
  assert.ok(near(await colourAt(page, own.x, own.y), own.hex), "coloured on the screen");
  assert.deepEqual((await saved(page)).steps, [own.area]);
  // Another number's area is not filled; its pot shows itself.
  await page.mouse.click(other.x, other.y);
  assert.equal(await page.locator(".pot.nudge").getAttribute("data-number"), String(other.colour));
  assert.equal((await saved(page)).steps.length, 1);
  // Holding a finger on it chooses its colour.
  await page.mouse.move(other.x, other.y); await page.mouse.down(); await page.waitForTimeout(650); await page.mouse.up();
  assert.equal(await chosen(page), other.colour);
  await page.mouse.click(other.x, other.y);
  await quiet(page);
  assert.deepEqual((await saved(page)).steps, [own.area, other.area]);
  // All areas of one colour: its pot is ticked and the next colour is chosen.
  for (const p of all.filter((q) => q.colour === other.colour && q.area !== other.area)) {
    await page.mouse.click(p.x, p.y);
  }
  assert.ok((await page.getAttribute(`[data-number="${other.colour}"]`, "class")).includes("complete"));
  assert.notEqual(await chosen(page), other.colour);
  await shot("page-later");
  await page.click("#show-picture"); await page.click("#options");
  await page.waitForTimeout(200);
  await shot("page-options");
  const before = await saved(page);
  await page.click("#back");
  await page.waitForSelector(`[data-continue="${PICTURE}"]`);
  assert.ok((await saved(page)).small > 2000, "a small picture of how far it is");
  await page.reload();
  await page.waitForSelector(`[data-continue="${PICTURE}"]`);
  await picturesShown(page);
  await shot("drawings-later");
  await page.click(`[data-continue="${PICTURE}"]`);
  await onPage(page);
  await quiet(page);
  assert.deepEqual((await saved(page)).steps, before.steps);
  assert.ok(near(await colourAt(page, own.x, own.y), own.hex), "still coloured");
  assert.deepEqual([problems, elsewhere], [[], []]);
});

test("a hint shows the smallest area left, in the middle and large enough", async (t) => {
  const { page, problems, shot } = await visit(t);
  await start(page, PICTURE);
  const all = await places(page), smallest = all.reduce((a, b) => (b.room < a.room ? b : a)), number = smallest.colour;
  assert.ok(smallest.room < 20);
  await page.click(`[data-number="${number}"]`);
  await page.click("#hint");
  await page.waitForTimeout(1300);
  await shot("hint");
  await page.mouse.click(...MIDDLE);
  const { steps: [area], hints } = await saved(page);
  assert.equal(hints, 1);
  assert.deepEqual([all[area].colour, all[area].room], [number, smallest.room]);
  assert.deepEqual(problems, []);
});

test("free: any colour, eraser, undo, redo, done", async (t) => {
  const { page, problems, shot } = await visit(t);
  await start(page, PICTURE, "free");
  const [a, b] = (await places(page)).filter((p) => p.room > 20);
  const at = async (p) => { await quiet(page); return colourAt(page, p.x + 8, p.y); };
  await page.click('[data-colour="#17171a"]');
  await page.mouse.click(a.x, a.y);
  assert.ok(near(await at(a), "#17171a"));
  await page.evaluate(() => { const wheel = document.getElementById("any-colour"); wheel.value = "#12ab56"; wheel.dispatchEvent(new Event("input")); });
  await page.mouse.click(a.x, a.y);
  await page.mouse.click(b.x, b.y);
  assert.ok(near(await at(a), "#12ab56") && near(await at(b), "#12ab56"));
  await page.click("#undo");
  assert.ok(near(await at(b), "#ffffff"));
  await page.click("#undo");
  assert.ok(near(await at(a), "#17171a"));
  await page.click("#redo");
  assert.ok(near(await at(a), "#12ab56"));
  await page.click("#eraser");
  await page.mouse.click(a.x, a.y);
  assert.ok(near(await at(a), "#ffffff"));
  assert.ok(await page.isDisabled("#finish"), "nothing coloured, so not done");
  await page.click("#undo");
  await shot("free");
  await page.click("#finish");
  await page.waitForSelector("#done", { timeout: 15_000 });
  await page.click("#done");
  const [result] = await stored(page, "finished").then((all) => all.map(({ mode, steps }) => ({ mode, steps: steps.length })));
  assert.deepEqual(result, { mode: "free", steps: 2 });
  assert.equal(await saved(page), undefined);
  assert.deepEqual(problems, []);
});

/** Fills the last three areas. */
const finish = async (page) => {
  await start(page, PICTURE);
  for (const { colour, x, y } of (await places(page)).slice(0, 3)) { await page.click(`[data-number="${colour}"]`); await page.mouse.click(x, y); }
  await page.waitForSelector(".palette", { state: "hidden" });
};

test("without animations, a setting, the message comes at once", async (t) => {
  const { page, server, problems } = await visit(t);
  await page.click("#tab-settings");
  await page.click("label:has(#animations)");
  await page.goto(`${server.url}?nearly-done`);
  await finish(page);
  await page.waitForSelector("#done");
  assert.equal(await page.locator("canvas.show").count(), 0);
  assert.deepEqual(problems, []);
});

// Also when the device asks for less motion: only the app's own setting counts.
for (const name of ["confetti", "balloons", "fireworks", "stars"]) test(`the end: replay, ${name}, message with the whole picture above it, gallery`, async (t) => {
  const { page, problems, shot } = await visit(t, { query: `?nearly-done&show=${name}`, reduced: true });
  await finish(page);
  await page.waitForTimeout(2200);
  if (name === "confetti") await shot("replay");
  assert.equal(await page.locator(".finish").count(), 0);
  await page.waitForSelector("canvas.show");
  await page.waitForTimeout(2300);
  assert.equal(await page.locator(".finish").count(), 0, "the show is alone first");
  await shot(`show-${name}`);
  await page.waitForSelector("#done");
  await page.waitForTimeout(700);
  await shot(`message-${name}`);
  assert.equal(await page.getAttribute(".finish", "data-show"), name);
  // The page lies on the light table; nothing of it is behind the message.
  const box = await page.evaluate(() => {
    const canvas = document.querySelector(".sheet-canvas"), { data } = canvas.getContext("2d").getImageData(canvas.width >> 1, 0, 1, canvas.height), rows = [];
    for (let y = 0; y < canvas.height; y++) if (Math.abs(data[y * 4] - 0xdf) + Math.abs(data[y * 4 + 1] - 0xe3) + Math.abs(data[y * 4 + 2] - 0xea) > 12) rows.push(y);
    return { top: rows[0] * innerHeight / canvas.height, bottom: rows.at(-1) * innerHeight / canvas.height, message: document.querySelector(".finish").getBoundingClientRect().top };
  });
  assert.ok(box.top >= 0 && box.bottom <= box.message && box.bottom - box.top > 480, JSON.stringify(box));
  await page.click("#done");
  assert.equal(await saved(page), undefined);
  await page.click("#tab-finished");
  await picturesShown(page);
  await shot("finished");
  await page.click(`[data-finished="${PICTURE}"]`);
  await page.waitForTimeout(500);
  await shot("finished-details");
  await page.click("#watch");
  const [download] = await Promise.all([page.waitForEvent("download"), page.click("#share")]);
  assert.match(download.suggestedFilename(), /^hallstatt.*\.jpg$/);
  await page.click("#again");
  await page.waitForSelector("#start");
  assert.deepEqual(problems, []);
});

test("a tap skips the show", async (t) => {
  const { page, problems } = await visit(t, { query: "?nearly-done" });
  await finish(page);
  await page.waitForTimeout(1200);
  await page.mouse.click(500, 300);
  await page.waitForSelector("#done", { timeout: 1500 });
  assert.deepEqual(problems, []);
});

test("moving and zooming: starts as large as possible, never gets lost, colours nothing by accident", async (t) => {
  const { page, problems, shot } = await visit(t);
  await start(page, PICTURE);
  const swipe = async (dx, dy) => { await page.mouse.move(556, 366); await page.mouse.down(); await page.mouse.move(556 + dx, 366 + dy, { steps: 6 }); await page.mouse.up(); await page.waitForTimeout(250); };
  const paper = () => page.evaluate(() => {
    const canvas = document.querySelector(".sheet-canvas"), { width: w, height: h } = canvas, { data } = canvas.getContext("2d").getImageData(0, 0, w, h), r = w / innerWidth, plain = (x, y) => { const i = (y * w + x) * 4; return Math.abs(data[i] - 0xdf) + Math.abs(data[i + 1] - 0xe3) + Math.abs(data[i + 2] - 0xea) < 9; };
    const columns = [], rows = [];
    for (let x = 0; x < w; x++) if (!plain(x, h * 0.75 | 0)) columns.push(x / r);
    for (let y = 0; y < h; y++) if (!plain(w >> 1, y)) rows.push(y / r);
    return { left: columns[0], right: columns.at(-1), top: rows[0], bottom: rows.at(-1) };
  });
  const first = await paper();
  assert.ok(first.bottom > 834 - 108 && first.bottom < 834 - 92 && first.bottom - first.top > 660, JSON.stringify(first));
  const boxes = await page.evaluate(() => [...document.querySelectorAll(".bar button")].map((b) => { const r = b.getBoundingClientRect(); return { left: r.left, right: r.right, bottom: r.bottom }; }));
  for (const b of boxes) assert.ok(b.bottom <= first.top || b.right <= first.left || b.left >= first.right, `covers the picture: ${JSON.stringify([b, first])}`);
  await swipe(400, 300);
  const pushed = await paper();
  assert.ok(pushed.left >= 0 && pushed.right <= 1112 && pushed.bottom <= first.bottom + 1 && Math.abs(pushed.right - pushed.left - first.right + first.left) < 2, `still whole: ${JSON.stringify(pushed)}`);
  await page.mouse.move(556, 366); await page.mouse.wheel(0, -700);
  await page.waitForTimeout(300);
  await shot("zoomed");
  for (let i = 0; i < 8; i++) await swipe(500, 330);
  const corner = await paper();
  assert.ok(corner.left > 100 && corner.left < 560 && corner.top > 100 && corner.top < 400, JSON.stringify(corner));
  // Two fingers.
  await page.evaluate(() => {
    const canvas = document.querySelector(".sheet-canvas");
    canvas.setPointerCapture = () => {};
    const send = (type, id, x, y) => canvas.dispatchEvent(new PointerEvent(type, { pointerId: id, clientX: x, clientY: y, bubbles: true, pointerType: "touch" }));
    send("pointerdown", 11, 600, 420); send("pointerdown", 12, 700, 420);
    for (let i = 1; i <= 10; i++) { send("pointermove", 11, 600 - i * 15, 420); send("pointermove", 12, 700 + i * 15, 420); }
    send("pointerup", 11, 450, 420); send("pointerup", 12, 850, 420);
  });
  assert.equal((await saved(page)).steps.length, 0);
  await page.click("#fit");
  await page.waitForTimeout(800);
  assert.deepEqual(await paper(), first);
  // How long an exact drawing of everything takes, and one frame while moving.
  t.diagnostic(await page.evaluate(async () => {
    const { store } = await import("./js/store.js"), { Shapes } = await import("./js/drawing.js"), { Sheet } = await import("./js/sheet.js"), [{ picture }] = await store.games(), game = await store.game(picture), shapes = new Shapes(game.drawing);
    const canvas = Object.assign(document.createElement("canvas"), { style: "position:fixed;inset:0;width:100%;height:100%" });
    document.body.append(canvas);
    const sheet = new Sheet(canvas, { game, shapes, table: "#888", freeArea: (w, h) => ({ left: 0, top: 0, right: w, bottom: h }), chosen: () => 3 }), time = (f, n) => { const s = performance.now(); for (let i = 0; i < n; i++) f(); sheet.still.getContext("2d").getImageData(0, 0, 1, 1); canvas.getContext("2d").getImageData(0, 0, 1, 1); return ((performance.now() - s) / n).toFixed(1); };
    const text = `${game.total} areas: exact ${time(() => sheet.exact(), 10)} ms, frame ${time(() => sheet.frame(performance.now()), 20)} ms`;
    sheet.close(); canvas.remove();
    return text;
  }));
  assert.deepEqual(problems, []);
});

for (const [language, mode] of [["en-GB", "numbers"], ["fr-FR", "free"], ["fr-FR", "numbers"]]) test(`everything fits upright: ${language}, ${mode}`, async (t) => {
  const { page, shot, problems } = await visit(t, { language, size: { width: 834, height: 1112 } });
  await picturesShown(page);
  await shot(`upright-drawings-${language.slice(0, 2)}`);
  await start(page, PICTURE, mode);
  await quiet(page);
  await shot(`upright-${language.slice(0, 2)}-${mode}`);
  const boxes = await page.evaluate(() => [...document.querySelectorAll(".bar button, .bar .time:not([hidden])")].map((b) => b.getBoundingClientRect()).map(({ left, right }) => [left, right]));
  assert.ok(boxes.every(([l, r]) => l >= 0 && r <= 834 - 8), JSON.stringify(boxes));
  assert.deepEqual(problems, []);
});
