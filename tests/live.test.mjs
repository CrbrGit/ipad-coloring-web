// The real library on GitHub, as players get it. Only run when the workflow is started by hand, since it needs the internet.
import assert from "node:assert/strict";
import { test } from "node:test";
import { onPage, picturesShown, visit } from "./browser.mjs";

test("the real library: list, small pictures, a drawing, and what is stored", { timeout: 150_000 }, async (t) => {
  const { page, server, problems, elsewhere, shot } = await visit(t, { real: true });
  await page.waitForSelector(".grid .card");
  await picturesShown(page);
  await shot("live-library");
  await page.click("#tab-settings");
  await page.waitForSelector('#offline-status[data-ready="true"]', { timeout: 100_000 });
  t.diagnostic(await page.textContent("#offline-status"));
  await page.click("#tab-drawings");
  await page.click(".grid .card:has(.away) >> nth=5");
  await page.click("#start");
  await onPage(page);
  await shot("live-page");
  await page.click("#back");
  assert.ok(!server.asked.some((name) => name.startsWith("library/")), "nothing from the app's own server");
  assert.ok(elsewhere.length > 100 && elsewhere.every((url) => url.startsWith("https://crbrgit.github.io/ipad-coloring-pictures/")));
  t.diagnostic(`${elsewhere.length} files from GitHub`);
  assert.deepEqual(problems, []);
});
