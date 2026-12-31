// Stores the app on the device and serves it from there, online or not.
// VERSION and FILES are written by scripts/stamp.py. A new version is fetched in the background and used at the next launch.
const VERSION = "2d95560cf897";
const FILES = {"icons/icon-180.png": "4ceb0d5ceba6", "icons/icon-192.png": "4ac4d354d9d3", "icons/icon-512.png": "6757c8d27b86", "./": "b02e5b5ba192", "js/addresses.js": "11e42ed5bd76", "js/backup.js": "70384937a61e", "js/celebrate.js": "987415f06d40", "js/crop.js": "aadfd6dbbfa8", "js/daily.js": "18caef1f55c9", "js/days.js": "ea9b1b1f0e7d", "js/drawing.js": "9b737c772036", "js/game.js": "25788da117ef", "js/main.js": "4a4f3658fa7c", "js/offline.js": "78ded95e0fef", "js/pages.js": "6104cac4e53a", "js/pictures.js": "4bfa9570e42a", "js/play.js": "b257b7f986f9", "js/settings.js": "c6c71dd54435", "js/setup.js": "a128e4b6802e", "js/sheet.js": "b40b602445d2", "js/sounds.js": "22ceed6231fa", "js/store.js": "68197fdf404f", "js/texts.js": "a6dcd1ce670b", "js/treat-worker.js": "9043c4c595c8", "js/treatment.js": "cb6ee3a9be09", "js/ui.js": "d47d30fa4669", "manifest.webmanifest": "e33a0bfb0e8b", "sounds/finish.wav": "9c30720788de", "sounds/snap.wav": "06fd5cab6c63", "style.css": "a118116a777e"};
const PREFIX = `coloring-web ${self.registration.scope} `;
const CACHE = PREFIX + VERSION;

self.addEventListener("install", (event) => {
  event.waitUntil((async () => {
    // All or nothing: one missing or outdated file keeps the previous version in use. Unchanged files come from that one.
    const earlier = await Promise.all((await caches.keys()).filter((name) => name.startsWith(PREFIX) && name !== CACHE).map((name) => caches.open(name)));
    const stored = async (address) => { for (const cache of earlier) { const found = await cache.match(address); if (found) return found; } };
    const responses = await Promise.all(Object.entries(FILES).map(async ([file, hash]) => {
      const address = `${file}?v=${hash}`;
      return [address, await stored(address) ?? await download(file, address, hash)];
    }));
    const cache = await caches.open(CACHE);
    await Promise.all(responses.map(([address, response]) => cache.put(address, response)));
  })());
});

/** A cache between server and device may keep old copies for hours, so a changed file has a new address, and code and data are checked. */
async function download(file, address, hash) {
  const response = await fetch(address, { cache: "reload" });
  if (!response.ok) throw new Error(`${file}: ${response.status}`);
  if (/\.(js|css|json)$/.test(file)) {
    const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", await response.clone().arrayBuffer()));
    if (!Array.from(digest, (byte) => byte.toString(16).padStart(2, "0")).join("").startsWith(hash)) throw new Error(`${file} is not the expected version`);
  }
  return response;
}

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    for (const name of await caches.keys()) if (name.startsWith(PREFIX) && name !== CACHE) await caches.delete(name);
    await self.clients.claim();
  })());
});

self.addEventListener("message", (event) => { if (event.data === "use-now") self.skipWaiting(); });

self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);
  if (event.request.method !== "GET" || url.origin !== location.origin) return;
  event.respondWith((async () => {
    const wanted = event.request.mode === "navigate" ? "./" : event.request;
    return await (await caches.open(CACHE)).match(wanted, { ignoreSearch: true }) ?? fetch(event.request);
  })());
});
