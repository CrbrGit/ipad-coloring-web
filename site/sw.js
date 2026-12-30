// Stores the app on the device and serves it from there, online or not.
// VERSION and FILES are written by scripts/stamp.py. A new version is fetched in the background and used at the next launch.
const VERSION = "08c71071a387";
const FILES = {"data/catalog.json": "65f88e75af1d", "icons/icon-180.png": "4ceb0d5ceba6", "icons/icon-192.png": "4ac4d354d9d3", "icons/icon-512.png": "6757c8d27b86", "./": "dd11bc595d33", "js/backup.js": "284e0321231c", "js/celebrate.js": "987415f06d40", "js/crop.js": "aadfd6dbbfa8", "js/daily.js": "d4bf29f36a82", "js/days.js": "ea9b1b1f0e7d", "js/drawing.js": "9b737c772036", "js/game.js": "25788da117ef", "js/main.js": "23521d97b3ee", "js/offline.js": "60ac2f56a09c", "js/pages.js": "3c0de9d56709", "js/pictures.js": "1aaef188dca2", "js/play.js": "b257b7f986f9", "js/settings.js": "55f97828258e", "js/setup.js": "bbcbcf84cd3b", "js/sheet.js": "b40b602445d2", "js/sounds.js": "22ceed6231fa", "js/store.js": "68197fdf404f", "js/texts.js": "639d04bdf1b7", "js/treat-worker.js": "9e35d193b022", "js/treatment.js": "b971a7d35ffe", "js/ui.js": "d47d30fa4669", "manifest.webmanifest": "e33a0bfb0e8b", "sounds/finish.wav": "9c30720788de", "sounds/snap.wav": "06fd5cab6c63", "style.css": "a118116a777e", "thumbs/p-00bcae58bab7a153.jpg": "539972762255", "thumbs/p-01f601071c0771ef.jpg": "751e2ec8ea29", "thumbs/p-041a9725540707b3.jpg": "68e3b8d18e39", "thumbs/p-056cdbed9acff78d.jpg": "00daa0fa2fd8", "thumbs/p-074c832c8c5b66f4.jpg": "13807fe35931", "thumbs/p-0a34c91c0e8ff803.jpg": "8093343a26a0", "thumbs/p-108916aded981be9.jpg": "0fb0db5dba9b", "thumbs/p-16f53e8d5e371334.jpg": "97fa26d97de6", "thumbs/p-1ee14d639cea0237.jpg": "bddd93b49fdb", "thumbs/p-1fb875332e58967e.jpg": "7fcfc5756b73", "thumbs/p-2231a388875e24f1.jpg": "743e968707e8", "thumbs/p-22d8b0b4244fd8c4.jpg": "978a496c42bc", "thumbs/p-2423734cf511061d.jpg": "637b89153a81", "thumbs/p-2994cb5574c7c47b.jpg": "d5b455b7eed3", "thumbs/p-2ca9619b9f20b504.jpg": "dd83e06b6ba1", "thumbs/p-325726b880e58788.jpg": "472a1d69a9b4", "thumbs/p-357ffa9d8f9e551c.jpg": "8bda63968984", "thumbs/p-3f3661b50b5a7eb0.jpg": "fa59c343d6d4", "thumbs/p-404a3275b6401c6c.jpg": "684039be32b5", "thumbs/p-500433977d85b924.jpg": "314694ee665a", "thumbs/p-5377e5deab75b1f1.jpg": "2c29f63a5856", "thumbs/p-57da7183c9ba3d9f.jpg": "c6cbaf2ed914", "thumbs/p-62f760a2a7550653.jpg": "ad1c6389246d", "thumbs/p-63df6c23f7aee02d.jpg": "4f12c2058471", "thumbs/p-65c61bf8cce9a486.jpg": "aec07397a4d3", "thumbs/p-6aca94d01d17593f.jpg": "599370ee96c9", "thumbs/p-7268587968e12e2b.jpg": "b9372af00891", "thumbs/p-7a65c41e390019a8.jpg": "f75b107f749e", "thumbs/p-7c619d1cf6953419.jpg": "7a86556b4bf8", "thumbs/p-7d33b5e27b7183d3.jpg": "b286109d1c33", "thumbs/p-8b36458258e86d57.jpg": "d68db21e7679", "thumbs/p-8c15aed78df1400f.jpg": "87884ee2fdb2", "thumbs/p-8d871ba0fa50511e.jpg": "6327ebd1543d", "thumbs/p-8df6bf2190b680fb.jpg": "e51b6f01c4af", "thumbs/p-90578075c3718f26.jpg": "8ec737f17bed", "thumbs/p-9283562f7017d338.jpg": "ff89c44373af", "thumbs/p-936650883076d1c4.jpg": "ae022b837049", "thumbs/p-9bde4bebd48fad20.jpg": "f02dba7a236b", "thumbs/p-9c942401b3421ff3.jpg": "df0426db9785", "thumbs/p-a0066f9cda08b215.jpg": "9e4dfcd406c3", "thumbs/p-af45b41937dae5b4.jpg": "1e9131a0c07c", "thumbs/p-afd320d442d48807.jpg": "34b1ff529b14", "thumbs/p-b09076dcb03dbea6.jpg": "c54ba1507b7c", "thumbs/p-bcf35b9a5821f19f.jpg": "f04efef56260", "thumbs/p-c440c86bff37b1d6.jpg": "109ea2606254", "thumbs/p-c5765248a4c7b03d.jpg": "b9a2173e22dd", "thumbs/p-c59d88eab80eb35c.jpg": "5561805310d7", "thumbs/p-ccb5d00f4e85f3dc.jpg": "0ddf756dd6f2", "thumbs/p-d0b10914ef3f3986.jpg": "e9ff72362eda", "thumbs/p-d49739844827708f.jpg": "90238572ece7", "thumbs/p-d6834853d5b35648.jpg": "40c3e4ef5889", "thumbs/p-d9b891481a6baa9f.jpg": "c1f5e695d17f", "thumbs/p-dc0e0cbb0f2fb88b.jpg": "13e3b2ef6131", "thumbs/p-de77bedb951988fd.jpg": "d4c2b8a4bd93", "thumbs/p-e41369eabf1f026b.jpg": "c59f07c52e4a", "thumbs/p-e5e5166f06d1bcfa.jpg": "96e87fa8118e", "thumbs/p-eb379227310f57eb.jpg": "582f260e1d47", "thumbs/p-ebe85f5320ded357.jpg": "c33e2b10ece0"};
const PREFIX = `coloring-web ${self.registration.scope} `;
const CACHE = PREFIX + VERSION;
// Filled by js/offline.js. Kept when the app is updated.
const PICTURES = `coloring-pictures ${self.registration.scope}`;
const LIBRARY = `coloring-library ${self.registration.scope}`;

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
    if (url.pathname.includes("/library/")) {
      const name = url.pathname.includes("/thumbs/") ? LIBRARY : PICTURES;
      return await (await caches.open(name)).match(event.request) ?? fetch(event.request);
    }
    if (url.pathname.includes("/drawings/")) return await (await caches.open(PICTURES)).match(event.request) ?? fetch(event.request);
    const wanted = event.request.mode === "navigate" ? "./" : event.request;
    return await (await caches.open(CACHE)).match(wanted, { ignoreSearch: true }) ?? fetch(event.request);
  })());
});
