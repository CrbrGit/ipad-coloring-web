// Stores the app on the device and serves it from there, online or not.
// VERSION and FILES are written by scripts/stamp.py. A new version is fetched in the background and used at the next launch.
const VERSION = "e815bde93d41";
const FILES = {"data/catalog.json": "78707ef3b3a3", "icons/icon-180.png": "4ceb0d5ceba6", "icons/icon-192.png": "4ac4d354d9d3", "icons/icon-512.png": "6757c8d27b86", "./": "dd11bc595d33", "js/backup.js": "dfc833d796fb", "js/celebrate.js": "987415f06d40", "js/crop.js": "aadfd6dbbfa8", "js/daily.js": "98544569befc", "js/days.js": "ea9b1b1f0e7d", "js/drawing.js": "ee1cd92fef63", "js/game.js": "12399e0d57e5", "js/main.js": "23521d97b3ee", "js/offline.js": "60ac2f56a09c", "js/pages.js": "2dc2a0afc921", "js/pictures.js": "2125b79fc4f8", "js/play.js": "20f395f68556", "js/settings.js": "55f97828258e", "js/setup.js": "06e082eb997b", "js/sheet.js": "da3c3e0037be", "js/sounds.js": "22ceed6231fa", "js/store.js": "68197fdf404f", "js/texts.js": "78aee24effdc", "js/treat-worker.js": "25ccd4bd3bf0", "js/treatment.js": "4341b33bf73f", "js/ui.js": "fce1d72da9e2", "manifest.webmanifest": "e33a0bfb0e8b", "sounds/finish.wav": "9c30720788de", "sounds/snap.wav": "06fd5cab6c63", "style.css": "6184ff7cd214", "thumbs/p-00bcae58bab7a153.jpg": "bd26fc088a31", "thumbs/p-01f601071c0771ef.jpg": "58eff0eb183a", "thumbs/p-041a9725540707b3.jpg": "8d00dd49c68d", "thumbs/p-056cdbed9acff78d.jpg": "f658ce892042", "thumbs/p-074c832c8c5b66f4.jpg": "1022a7d9b6a1", "thumbs/p-0a34c91c0e8ff803.jpg": "e9a81e3cfa75", "thumbs/p-108916aded981be9.jpg": "fd83d458a2af", "thumbs/p-16f53e8d5e371334.jpg": "964b57c7a8d0", "thumbs/p-1ee14d639cea0237.jpg": "58122796d9f2", "thumbs/p-1fb875332e58967e.jpg": "0c8e5d7ba234", "thumbs/p-2231a388875e24f1.jpg": "c988839be55f", "thumbs/p-22d8b0b4244fd8c4.jpg": "598d61def78d", "thumbs/p-2423734cf511061d.jpg": "075cdb066beb", "thumbs/p-2994cb5574c7c47b.jpg": "b7f5a9ca9f2c", "thumbs/p-2ca9619b9f20b504.jpg": "afba7a45d0ce", "thumbs/p-325726b880e58788.jpg": "56aacaf427bf", "thumbs/p-357ffa9d8f9e551c.jpg": "7bc148de3897", "thumbs/p-3f3661b50b5a7eb0.jpg": "f224493ef006", "thumbs/p-404a3275b6401c6c.jpg": "636378838814", "thumbs/p-500433977d85b924.jpg": "04dc74fe581f", "thumbs/p-5377e5deab75b1f1.jpg": "91a63165b528", "thumbs/p-57da7183c9ba3d9f.jpg": "9b1f3a1d846d", "thumbs/p-62f760a2a7550653.jpg": "dfcee8bb2093", "thumbs/p-63df6c23f7aee02d.jpg": "2c83b96ae68a", "thumbs/p-65c61bf8cce9a486.jpg": "32ec67689500", "thumbs/p-6aca94d01d17593f.jpg": "cb35d73de66f", "thumbs/p-7268587968e12e2b.jpg": "1834d5470866", "thumbs/p-7a65c41e390019a8.jpg": "316989764d89", "thumbs/p-7c619d1cf6953419.jpg": "c459b1092814", "thumbs/p-7d33b5e27b7183d3.jpg": "91a5f82119d5", "thumbs/p-8b36458258e86d57.jpg": "6bbe65c564ca", "thumbs/p-8c15aed78df1400f.jpg": "a1e5d6b35b59", "thumbs/p-8d871ba0fa50511e.jpg": "0a254228a4b3", "thumbs/p-8df6bf2190b680fb.jpg": "c90bb3b6a13b", "thumbs/p-90578075c3718f26.jpg": "a046cee5f5a5", "thumbs/p-9283562f7017d338.jpg": "041522f0c479", "thumbs/p-936650883076d1c4.jpg": "8c404c326115", "thumbs/p-9bde4bebd48fad20.jpg": "88d71c5e04aa", "thumbs/p-9c942401b3421ff3.jpg": "2c1cb37481b1", "thumbs/p-a0066f9cda08b215.jpg": "77c3e3aa4984", "thumbs/p-af45b41937dae5b4.jpg": "5892b59634bd", "thumbs/p-afd320d442d48807.jpg": "b99947c722a7", "thumbs/p-b09076dcb03dbea6.jpg": "cde4366b53b0", "thumbs/p-bcf35b9a5821f19f.jpg": "b04ee7a36aaf", "thumbs/p-c440c86bff37b1d6.jpg": "5b50fef5cb2e", "thumbs/p-c5765248a4c7b03d.jpg": "a3a9f6ed14ab", "thumbs/p-c59d88eab80eb35c.jpg": "fa311aea8b54", "thumbs/p-ccb5d00f4e85f3dc.jpg": "cf1f4b2bcb51", "thumbs/p-d0b10914ef3f3986.jpg": "a3ec60efce34", "thumbs/p-d49739844827708f.jpg": "e312438e8aa3", "thumbs/p-d6834853d5b35648.jpg": "8ff5534cad70", "thumbs/p-d8de8d9575b02e3b.jpg": "69f121cce201", "thumbs/p-dc0e0cbb0f2fb88b.jpg": "5b25c735d50d", "thumbs/p-de77bedb951988fd.jpg": "03ff1b10edcb", "thumbs/p-e41369eabf1f026b.jpg": "0483036efce5", "thumbs/p-e5e5166f06d1bcfa.jpg": "9384348ea7a2", "thumbs/p-eb379227310f57eb.jpg": "5c0fd913ff54", "thumbs/p-ebe85f5320ded357.jpg": "3e283c0a96b2"};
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
