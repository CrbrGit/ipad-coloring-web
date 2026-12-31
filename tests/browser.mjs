// Opens the real pages in WebKit, Safari's engine, on a screen like an iPad Air 3. Needs Playwright.
import { createHash } from "node:crypto";
import { createReadStream, existsSync, mkdirSync, readFileSync } from "node:fs";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { extname, join, normalize } from "node:path";
import { after, before } from "node:test";
import { fileURLToPath } from "node:url";

const { webkit } = createRequire(join(process.env.PLAYWRIGHT_DIR ?? process.cwd(), "package.json"))("playwright");
export const site = fileURLToPath(new URL("../site/", import.meta.url));
const shots = fileURLToPath(new URL("../shots/", import.meta.url));
const types = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".jpg": "image/jpeg", ".png": "image/png", ".bin": "application/octet-stream", ".wav": "audio/wav", ".json": "application/json", ".webmanifest": "application/manifest+json" };
let browser;
before(async () => { mkdirSync(shots, { recursive: true }); browser = await webkit.launch(); });
after(() => browser.close());

/** A small library as library/prepare.py makes it, see samples.py. */
export const samples = new URL("library/", import.meta.url);
export const catalog = JSON.parse(readFileSync(new URL("catalog.json", samples))).pictures;
const sampled = (name) => { const file = new URL(name, samples); return existsSync(file) ? readFileSync(file) : undefined; };

/** The app as tested takes its pictures from the test server instead of GitHub: another addresses.js, and its fingerprint in sw.js. */
const print = (text) => createHash("sha256").update(text).digest("hex").slice(0, 12), read = (name) => readFileSync(join(site, name), "utf8");
const ADDRESSES = 'export const LIBRARY = "library/";\n';
const replaced = { "js/addresses.js": ADDRESSES, "sw.js": read("sw.js").replace(print(read("js/addresses.js")), print(ADDRESSES)) };
/** A file of the site as the test server gives it. */
export const siteFile = (name) => replaced[name] ?? read(name);

/** Serves the site in a subfolder, as a real server might. `library(name)` gives the content of files in the picture library. `real` leaves the address as it is: the pictures come from GitHub. `changed` replaces the content of single files, or is a function giving it for the `v` in the address. */
async function serve(library = sampled, real = false) {
  const changed = {}, asked = [];
  const state = { library };
  const server = createServer((request, response) => {
    const { pathname, searchParams } = new URL(request.url, "http://x"), path = normalize(pathname), name = path.replace(/^\/coloriage\//, "") || "index.html", file = join(site, name);
    asked.push(name);
    if (state.silent) return;
    if (state.busy && name.startsWith("library/")) { response.writeHead(429).end(); return; }
    if (name.startsWith("library/")) {
      const content = state.library(name.slice(8));
      response.writeHead(content ? 200 : 404, { "content-type": types[extname(name)] }).end(content);
      return;
    }
    if (!path.startsWith("/coloriage/") || !existsSync(file)) { response.writeHead(404).end(); return; }
    response.writeHead(200, { "content-type": types[extname(file)] });
    const content = typeof changed[name] === "function" ? changed[name](searchParams.get("v")) : changed[name] ?? (real ? undefined : replaced[name]);
    if (content) response.end(content); else createReadStream(file).pipe(response);
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  return { url: `http://127.0.0.1:${server.address().port}/coloriage/`, changed, asked, state, stop: () => new Promise((r) => { server.close(r); server.closeAllConnections(); }) };
}

/** `scale: 1` saves half a gigabyte of memory, for long tests that are not about looks. */
export async function visit(t, { language = "en-GB", query = "", size = { width: 1112, height: 834 }, dark = false, reduced = false, library, scale = 2, real } = {}) {
  const server = await serve(library, real);
  const context = await browser.newContext({ viewport: size, deviceScaleFactor: scale, hasTouch: true, locale: language, colorScheme: dark ? "dark" : "light", reducedMotion: reduced ? "reduce" : "no-preference", acceptDownloads: true });
  const page = await context.newPage(), problems = [], elsewhere = [];
  page.setDefaultTimeout(20_000);
  page.on("pageerror", (e) => problems.push(String(e)));
  // WebKit reports saving that was cut off by leaving the page. It continues at the next visit.
  page.on("console", (m) => { if (m.type() === "error" && !m.text().includes("Context is stopped")) problems.push(m.text()); });
  page.on("request", (r) => { if (!r.url().startsWith(server.url) && !/^(data|blob):/.test(r.url())) elsewhere.push(r.url()); });
  t.after(async () => { if (problems.length) t.diagnostic(`Error on the page: ${problems.join(" | ")}`); await context.close(); await server.stop(); });
  await page.goto(server.url + query);
  await page.waitForSelector("main");
  // Playwright adds an inline style for each screenshot, which our security policy refuses: not a fault of the page.
  const shot = async (name) => {
    const already = problems.length;
    await page.screenshot({ path: `${shots}${name}.png` });
    await page.waitForTimeout(100);
    problems.push(...problems.splice(already).filter((text) => !text.startsWith("Refused to apply a stylesheet")));
  };
  return { page, server, problems, elsewhere, shot };
}

export const version = () => readFileSync(join(site, "sw.js"), "utf8").match(/VERSION = "(\w+)"/)[1];
/** What the app has stored, read through its own code. */
export const stored = (page, what, ...values) => page.evaluate(async ([name, args]) => {
  const { store } = await import("./js/store.js");
  return store[name](...args);
}, [what, values]);
/** The drawing in progress as stored, without the drawing itself. */
export const saved = (page) => page.evaluate(async () => { const { store } = await import("./js/store.js"), [game] = await store.games(); if (!game) return undefined; const { drawing, thumb, ...rest } = game; return { ...rest, small: thumb?.size ?? 0 }; });

/** Opens a picture and begins to colour it in. */
export async function start(page, picture, mode = "numbers") {
  await page.click(`[data-picture="${picture}"]`);
  await page.click(`#mode-${mode}`);
  await page.click("#start");
  await onPage(page);
}
export const onPage = (page) => page.waitForSelector(".palette .pot", { state: "visible" }).then(() => page.waitForTimeout(250));

/** Where the numbers of all areas are on the screen, while the whole page is shown. As { area, colour, x, y, room }. */
export const places = (page) => page.evaluate(async () => {
  const { store } = await import("./js/store.js"), [{ picture }] = await store.games(), { drawing } = await store.game(picture), sides = document.getElementById("game").classList.contains("sides");
  const free = { left: sides ? 72 : 12, right: innerWidth - (sides ? 72 : 12), top: sides ? 10 : 66, bottom: innerHeight - 102 };
  const zoom = Math.min((free.right - free.left) / drawing.width, (free.bottom - free.top) / drawing.height);
  const x0 = (free.left + free.right - drawing.width * zoom) / 2, y0 = (free.top + free.bottom - drawing.height * zoom) / 2;
  return drawing.areas.map(([colour, , [x, y, room]], area) => ({ area, colour, x: x0 + x * zoom, y: y0 + y * zoom, room: room * zoom, hex: drawing.palette[colour] }));
});
/** The colour on the screen at a point, as #rrggbb. */
export const colourAt = (page, x, y) => page.evaluate(([px, py]) => {
  const canvas = document.querySelector(".sheet-canvas"), r = canvas.width / canvas.clientWidth, { data } = canvas.getContext("2d").getImageData(px * r, py * r, 1, 1);
  return `#${[0, 1, 2].map((i) => data[i].toString(16).padStart(2, "0")).join("")}`;
}, [x, y]);

/** Whether every picture in view is loaded. */
export const picturesShown = (page) => page.waitForFunction(() => {
  const inView = [...document.querySelectorAll("main img")].filter((i) => { const r = i.getBoundingClientRect(); return r.top < innerHeight && r.bottom > 0; });
  return inView.length > 0 && inView.every((i) => i.complete && i.naturalWidth > 0) && inView.length;
}).then((handle) => handle.jsonValue());
