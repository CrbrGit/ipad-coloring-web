// Everything the player creates, in the browser's own database on this device.
import { pack, unpack } from "./drawing.js";
import { Game } from "./game.js";

const request = (r) => new Promise((resolve, reject) => { r.onsuccess = () => resolve(r.result); r.onerror = () => reject(r.error); });

let opening = null;
function database() {
  opening ??= new Promise((resolve, reject) => {
    const r = indexedDB.open("coloring", 1);
    r.onupgradeneeded = () => {
      r.result.createObjectStore("games", { keyPath: "picture" });
      r.result.createObjectStore("finished", { keyPath: "id" });
      r.result.createObjectStore("photos", { keyPath: "id" });
    };
    r.onsuccess = () => {
      // iPadOS may close the connection while the app is in the background; the next call opens a new one.
      r.result.onclose = () => { opening = null; };
      r.result.onversionchange = () => { r.result.close(); opening = null; };
      resolve(r.result);
    };
    r.onerror = () => { opening = null; reject(r.error); };
  });
  return opening;
}

/** Runs `body` in one transaction: all of it is stored, or nothing. */
async function transaction(names, mode, body, again = true) {
  let t;
  try { t = (await database()).transaction(names, mode); } catch (error) {
    opening = null;
    if (again) return transaction(names, mode, body, false);
    throw error;
  }
  const finished = new Promise((resolve, reject) => {
    t.oncomplete = resolve;
    t.onerror = t.onabort = () => reject(t.error ?? new Error("Not stored"));
  });
  finished.catch(() => {});
  const result = await body(...names.map((name) => t.objectStore(name)));
  await finished;
  return result;
}

// Drawings are kept with everything that needs them, compressed, about 20 KB each. So neither a drawing in progress nor a
// result ever depends on the server or on a later version of the same picture. Pictures are kept as plain bytes: WebKit does
// not store files in every mode, private windows for example.
const packed = new WeakMap();
async function bytesOf(drawing) {
  if (!packed.has(drawing)) packed.set(drawing, await pack(drawing));
  return packed.get(drawing);
}
const jpeg = (bytes) => (bytes ? new Blob([bytes], { type: "image/jpeg" }) : null);
const small = (record) => ({ ...record, thumb: jpeg(record.thumb) });

/** Brings a stored game back to life. Throws when it is damaged. */
export async function revived({ picture, mode, drawing, steps, hints, seconds }) {
  const plain = await unpack(drawing);
  packed.set(plain, drawing);
  return new Game({ version: 1, picture, drawing: plain, mode, steps, hints, seconds });
}
const facts = (game) => ({ picture: game.picture, mode: game.mode, level: game.drawing.level, areas: game.total, steps: structuredClone(game.steps), hints: game.hints, seconds: game.seconds });

export const store = {
  /** Unfinished drawings, latest first, as stored: `store.game` gives one to play. */
  async games() {
    const all = await transaction(["games"], "readonly", (games) => request(games.getAll()));
    return all.map(small).sort((a, b) => b.updatedAt - a.updatedAt);
  },
  async game(picture) {
    const found = await transaction(["games"], "readonly", (games) => request(games.get(picture)));
    try { return found ? await revived(found) : null; } catch (error) { console.error(error); return null; }
  },
  /** `thumb` is a small picture of how far it is. Without one the earlier one stays. */
  async save(game, thumb = null) {
    const record = { ...facts(game), drawing: await bytesOf(game.drawing), progress: game.progress, thumb: thumb && await thumb.arrayBuffer(), updatedAt: Date.now() };
    return transaction(["games"], "readwrite", async (games) => {
      record.thumb ??= (await request(games.get(game.picture)))?.thumb ?? null;
      games.put(record);
    });
  },

  /** Records the result and removes the drawing in progress. */
  async finish(game, thumb) {
    const result = { ...facts(game), id: crypto.randomUUID(), drawing: await bytesOf(game.drawing), thumb: await thumb.arrayBuffer(), finishedAt: Date.now() };
    return transaction(["finished", "games"], "readwrite", (finished, games) => { finished.put(result); games.delete(game.picture); });
  },
  async finished() {
    const all = await transaction(["finished"], "readonly", (finished) => request(finished.getAll()));
    return all.map(small).sort((a, b) => b.finishedAt - a.finishedAt);
  },
  removeFinished: (id) => transaction(["finished"], "readwrite", (finished) => request(finished.delete(id))),

  /** Own pictures: { id, addedAt, thumb, drawings }, with the packed drawings by level. The photo itself is not kept. */
  async photos() {
    const all = await transaction(["photos"], "readonly", (photos) => request(photos.getAll()));
    return all.map(small).sort((a, b) => b.addedAt - a.addedAt);
  },
  photo: (id) => transaction(["photos"], "readonly", (photos) => request(photos.get(id))),
  async addPhoto(photo) {
    const ready = { ...photo, thumb: await photo.thumb.arrayBuffer() };
    return transaction(["photos"], "readwrite", (photos) => request(photos.put(ready)));
  },
  /** Also removes everything that needs the picture to be shown. */
  removePhoto: (id) => transaction(["photos", "games", "finished"], "readwrite", async (photos, games, finished) => {
    photos.delete(id);
    games.delete(id);
    for (const f of await request(finished.getAll())) if (f.picture === id) finished.delete(f.id);
  }),

  /** Everything as stored, for a backup. */
  everything: () => transaction(["games", "finished", "photos"], "readonly", async (...all) => {
    const [games, finished, photos] = await Promise.all(all.map((s) => request(s.getAll())));
    return { games, finished, photos };
  }),
  /** Adds a checked backup to what is there; for the same picture the later version stays. */
  merge: ({ games, finished, photos }) => transaction(["games", "finished", "photos"], "readwrite", async (g, f, p) => {
    for (const game of games) {
      const own = await request(g.get(game.picture));
      if (!own || own.updatedAt < game.updatedAt) g.put(game);
    }
    for (const item of finished) f.put(item);
    for (const photo of photos) p.put(photo);
  }),
};
