// Stores the app on the device and serves it from there, online or not.
// VERSION and FILES are written by scripts/stamp.py. A new version is fetched in the background and used at the next launch.
const VERSION = "9ac3db493634";
const FILES = {"data/catalog.json": "557130cd5754", "icons/icon-180.png": "4ceb0d5ceba6", "icons/icon-192.png": "4ac4d354d9d3", "icons/icon-512.png": "6757c8d27b86", "./": "dd11bc595d33", "js/backup.js": "dfc833d796fb", "js/celebrate.js": "987415f06d40", "js/crop.js": "aadfd6dbbfa8", "js/daily.js": "98544569befc", "js/days.js": "ea9b1b1f0e7d", "js/drawing.js": "ee1cd92fef63", "js/game.js": "71812f483a67", "js/main.js": "23521d97b3ee", "js/offline.js": "60ac2f56a09c", "js/pages.js": "2dc2a0afc921", "js/pictures.js": "2125b79fc4f8", "js/play.js": "d4f0d29e04bf", "js/settings.js": "55f97828258e", "js/setup.js": "06e082eb997b", "js/sheet.js": "40abc267e161", "js/sounds.js": "22ceed6231fa", "js/store.js": "68197fdf404f", "js/texts.js": "78aee24effdc", "js/treat-worker.js": "25ccd4bd3bf0", "js/treatment.js": "d824488200e4", "js/ui.js": "fce1d72da9e2", "manifest.webmanifest": "e33a0bfb0e8b", "sounds/finish.wav": "9c30720788de", "sounds/snap.wav": "06fd5cab6c63", "style.css": "b285af903c3e", "thumbs/p-00bcae58bab7a153.jpg": "8b04eb9cb1c2", "thumbs/p-01f601071c0771ef.jpg": "d2aeb5bee3cc", "thumbs/p-041a9725540707b3.jpg": "e7fa08ec29fe", "thumbs/p-056cdbed9acff78d.jpg": "f019c196e542", "thumbs/p-074c832c8c5b66f4.jpg": "cddf386b723d", "thumbs/p-0a34c91c0e8ff803.jpg": "d8e4ea178e38", "thumbs/p-108916aded981be9.jpg": "8a15b91c6db0", "thumbs/p-16f53e8d5e371334.jpg": "11b6686e5ee0", "thumbs/p-1ee14d639cea0237.jpg": "4760208d1d2a", "thumbs/p-1fb875332e58967e.jpg": "616ddccc80f6", "thumbs/p-2231a388875e24f1.jpg": "651c982c9a64", "thumbs/p-22d8b0b4244fd8c4.jpg": "13fe9c342677", "thumbs/p-2423734cf511061d.jpg": "d65042297f8d", "thumbs/p-2994cb5574c7c47b.jpg": "73dabeebfdbd", "thumbs/p-2ca9619b9f20b504.jpg": "8fce0d109034", "thumbs/p-325726b880e58788.jpg": "b9d0d24312c0", "thumbs/p-357ffa9d8f9e551c.jpg": "6533a2ee8eab", "thumbs/p-3f3661b50b5a7eb0.jpg": "d1d50b40e59d", "thumbs/p-404a3275b6401c6c.jpg": "b48c82c7e536", "thumbs/p-500433977d85b924.jpg": "a8a49f43de1b", "thumbs/p-5377e5deab75b1f1.jpg": "3a0102f3b65d", "thumbs/p-57da7183c9ba3d9f.jpg": "edfab866671d", "thumbs/p-62f760a2a7550653.jpg": "c33ac2a35dea", "thumbs/p-63df6c23f7aee02d.jpg": "5d6bc431b2cb", "thumbs/p-65c61bf8cce9a486.jpg": "40d57c7b02b2", "thumbs/p-6aca94d01d17593f.jpg": "8cad2e1d5163", "thumbs/p-7268587968e12e2b.jpg": "3cd76258b63d", "thumbs/p-7a65c41e390019a8.jpg": "10e85ebb9c76", "thumbs/p-7c619d1cf6953419.jpg": "88bc97db50df", "thumbs/p-7d33b5e27b7183d3.jpg": "5d8c4d31cd98", "thumbs/p-8b36458258e86d57.jpg": "329be1794141", "thumbs/p-8c15aed78df1400f.jpg": "2f54c1ff37db", "thumbs/p-8d871ba0fa50511e.jpg": "2713704b980a", "thumbs/p-8df6bf2190b680fb.jpg": "4fef2f667348", "thumbs/p-90578075c3718f26.jpg": "18935129439f", "thumbs/p-9283562f7017d338.jpg": "0afec96fa124", "thumbs/p-936650883076d1c4.jpg": "5b26cb09ba17", "thumbs/p-9bde4bebd48fad20.jpg": "d18d9e967e36", "thumbs/p-9c942401b3421ff3.jpg": "0b756667b9bb", "thumbs/p-a0066f9cda08b215.jpg": "389b84895705", "thumbs/p-af45b41937dae5b4.jpg": "10474500a9c5", "thumbs/p-afd320d442d48807.jpg": "bcd9a900ad7d", "thumbs/p-b09076dcb03dbea6.jpg": "6cfd72922918", "thumbs/p-bcf35b9a5821f19f.jpg": "96f82d109eed", "thumbs/p-c440c86bff37b1d6.jpg": "ecd699fb4f23", "thumbs/p-c5765248a4c7b03d.jpg": "40b052577ea4", "thumbs/p-c59d88eab80eb35c.jpg": "89e1e8c5ff9d", "thumbs/p-ccb5d00f4e85f3dc.jpg": "5675b3afc3fd", "thumbs/p-d0b10914ef3f3986.jpg": "4294c582068f", "thumbs/p-d49739844827708f.jpg": "ffeda79de1ae", "thumbs/p-d6834853d5b35648.jpg": "adae24e0a1b4", "thumbs/p-d9b891481a6baa9f.jpg": "af44bd67eb7a", "thumbs/p-dc0e0cbb0f2fb88b.jpg": "56a7de869e02", "thumbs/p-de77bedb951988fd.jpg": "61b6bda91988", "thumbs/p-e41369eabf1f026b.jpg": "9225863eff89", "thumbs/p-e5e5166f06d1bcfa.jpg": "f86ec3b80b01", "thumbs/p-eb379227310f57eb.jpg": "2582f0fe7beb", "thumbs/p-ebe85f5320ded357.jpg": "57f329c143f1"};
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
