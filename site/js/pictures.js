// Finds the pictures to colour in: from the library on the internet (see addresses.js), or the player's own. Own ones have ids starting with "my-".
import { LIBRARY } from "./addresses.js";
import { asJpeg, unpack } from "./drawing.js";
import { store } from "./store.js";
import { date, language, t } from "./texts.js";

/** Everything to choose from. Changes when the library does, and is empty before it was read for the first time. */
export const catalog = [];
/** Also the pictures no longer offered, but still needed for a puzzle or a result. They are marked `gone`. */
export const known = new Map();
function offer(library) {
  known.clear();
  for (const p of library) known.set(p.id, p);
  catalog.length = 0;
  for (const p of known.values()) if (!p.gone) catalog.push(p);
}

// The browser's store for files. Missing without https.
const scope = new URL("./", location).href;
const open = async (name) => { try { return await caches.open(`${name} ${scope}`); } catch { return null; } };
export const pictureStore = () => open("coloring-pictures");
export const libraryStore = () => open("coloring-library");
const LIST = "library/catalog.json";

const short = (value, most) => (typeof value === "string" ? value.slice(0, most) : undefined);
function checked(content) {
  if (content?.format !== 1 || !Array.isArray(content.pictures)) throw new Error("No picture list");
  return content.pictures.filter((p) => /^p-[0-9a-f]{16}$/.test(p?.id) && /^[0-9a-f]{10}$/.test(p.version)).map((p) => ({
    id: p.id, version: p.version, category: short(p.category, 40) ?? "", title: { en: short(p.title?.en, 120), fr: short(p.title?.fr, 120) },
    author: short(p.author, 300), source: short(p.source, 300), license: short(p.license, 300), level: p.level, areas: Number(p.areas) || 0,
    // Entries from before there was one drawing per picture have no level: their drawings are not there any more.
    ...p.gone === true || ![0, 1, 2, 3].includes(p.level) ? { gone: true } : {},
  }));
}

/** Fetches a file, but never more than `most` bytes, whatever the server sends. An error with `useless` means that asking again would not help. */
async function download(address, most, patience, options = {}) {
  const useless = (text) => Object.assign(new Error(`${address}: ${text}`), { useless: true });
  const response = await fetch(address, { ...options, credentials: "omit", referrerPolicy: "no-referrer", redirect: "error", signal: AbortSignal.timeout(patience) });
  // Anything but a missing file may pass, such as too many requests: then nothing more is asked for now.
  if (!response.ok) throw response.status === 404 ? useless(404) : new Error(`${address}: ${response.status}`);
  const parts = [], reader = response.body.getReader();
  let size = 0;
  for (let part; !(part = await reader.read()).done;) {
    size += part.value.length;
    if (size > most) { reader.cancel().catch(() => {}); throw useless("too large"); }
    parts.push(part.value);
  }
  return new Blob(parts, { type: options.type ?? "" });
}

/** Takes over the library's current list. Returns whether anything changed. Without one, or offline, the last list stays. */
export async function refreshLibrary() {
  let fresh;
  try {
    fresh = checked(JSON.parse(await (await download(`${LIBRARY}catalog.json?now=${Date.now()}`, 5_000_000, 20_000, { cache: "no-store" })).text()));
  } catch { return false; }
  const ids = new Set(fresh.map((p) => p.id)), used = new Set([...await store.games(), ...await store.finished()].map((r) => r.picture));
  const before = [...known.values()];
  const list = [...fresh, ...before.filter((p) => !ids.has(p.id) && used.has(p.id)).map((p) => ({ ...p, gone: true }))];
  if (JSON.stringify(list) === JSON.stringify(before)) return false;
  offer(list);
  try { await (await libraryStore())?.put(LIST, Response.json({ format: 1, pictures: list })); } catch { /* Read again next time. */ }
  return true;
}

try { offer(checked(await (await (await libraryStore()).match(LIST)).json())); } catch { offer([]); }

export const isOwn = (id) => id.startsWith("my-");
/** A drawing in progress goes on even if the library does not know its picture any more. */
export const exists = (id, photos) => !isOwn(id) || photos.some((p) => p.id === id);
/** The two kinds of files: their names, and where they are kept on this device. The level of a drawing is 0 for a line drawing, else 1 to 3, by its colours. */
const KINDS = { drawings: [({ id, level }) => `drawings/${id}-${level}.bin`, pictureStore], thumbs: [({ id }) => `thumbs/${id}.jpg`, libraryStore] };
const path = (kind, picture) => `${KINDS[kind][0](picture)}?v=${picture.version}`;
/** The name under which a file is kept on this device. */
export const nameOf = (kind, picture) => `library/${path(kind, picture)}`;
export const storeOf = (kind) => KINDS[kind][1]();
const storedFile = async (kind, picture) => (await (await storeOf(kind))?.match(nameOf(kind, picture)))?.blob();
/** Fetches a file of a picture and keeps it on this device. With `mustKeep`, a full device is an error. */
export async function fetchFile(kind, picture, patience, mustKeep = false) {
  const file = await download(LIBRARY + path(kind, picture), 1_000_000, patience, { type: kind === "thumbs" ? "image/jpeg" : "application/octet-stream" });
  const content = await file.arrayBuffer(), [first, second] = new Uint8Array(content.slice(0, 2));
  const usable = kind === "thumbs" ? first === 0xff && second === 0xd8 : await unpack(content).then(() => true, () => false);
  if (!usable) throw Object.assign(new Error(`${nameOf(kind, picture)} is not usable`), { useless: true });
  try { await (await storeOf(kind))?.put(nameOf(kind, picture), new Response(file)); } catch (error) { if (mustKeep) throw error; }
  return file;
}
export const title = (id) => (isOwn(id) ? t("My picture") : known.get(id)?.title[language] ?? known.get(id)?.title.en ?? t("Picture"));
export const photoTitle = (photo) => date(photo.addedAt, { dateStyle: "medium" });

const urls = new Map();
/** Address of a file on this device, valid until `forget`. */
export function urlOf(key, file) {
  if (!urls.has(key) && file) urls.set(key, URL.createObjectURL(file));
  return urls.get(key) ?? "";
}
export function forget(key) { URL.revokeObjectURL(urls.get(key)); urls.delete(key); }
/** Address of the small, coloured version of an own picture. */
export const ownThumbnail = (id, photos) => urlOf(id, photos.find((p) => p.id === id)?.thumb);

/** The small, coloured version of a picture from the library, or null when it is neither stored nor reachable. */
export async function smallFile(id) {
  const picture = known.get(id);
  if (!picture) return null;
  try { return await storedFile("thumbs", picture) ?? await fetchFile("thumbs", picture, 15_000); } catch { return null; }
}

/** The drawing of a picture, or null when it is neither stored nor reachable. One fetched for this is stored. */
export async function drawingOf(id) {
  try {
    if (isOwn(id)) {
      // Own pictures from earlier versions have three drawings.
      const { drawings } = await store.photo(id);
      return await unpack(drawings[2] ?? Object.values(drawings)[0]);
    }
    const picture = known.get(id), file = await storedFile("drawings", picture) ?? await fetchFile("drawings", picture, 15_000);
    return await unpack(await file.arrayBuffer());
  } catch (error) { console.warn(error); return null; }
}

/** Ids of the pictures whose drawing is on this device. */
export async function storedPictures() {
  const keys = await (await pictureStore())?.keys() ?? [];
  return new Set(keys.map(({ url }) => url.match(/\/drawings\/(.+)-[0-3]\.bin/)?.[1]));
}

const RECENT = "coloring-recent";
/** Pictures opened lately, latest first. They stay on the device for a while. */
export function recent() { try { const ids = JSON.parse(localStorage.getItem(RECENT)); return Array.isArray(ids) ? ids : []; } catch { return []; } }
export function remember(id) {
  try { localStorage.setItem(RECENT, JSON.stringify([id, ...recent().filter((other) => other !== id)].slice(0, 30))); } catch { /* Not important. */ }
}

export async function decode(file) {
  const image = new Image(), url = URL.createObjectURL(file);
  image.src = url;
  try { await image.decode(); return image; } catch { return null; } finally { setTimeout(() => URL.revokeObjectURL(url), 10_000); }
}

/** Makes the drawing of an own picture, in a process of its own so that the page stays usable. `part` is what to use of it. */
export async function ownPicture(image, part) {
  const canvas = document.createElement("canvas"), ctx = canvas.getContext("2d", { willReadFrequently: true });
  const pixels = (scale) => {
    const width = Math.round(part.width * scale), height = Math.round(part.height * scale);
    Object.assign(canvas, { width, height });
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, width, height);
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(image, part.x, part.y, part.width, part.height, 0, 0, width, height);
    return { data: ctx.getImageData(0, 0, width, height).data, width, height };
  };
  const { isLineDrawing, LONGEST, LONGEST_LINES } = await import("./treatment.js"), longest = Math.max(part.width, part.height);
  let picture = pixels(Math.min(1, LONGEST / longest));
  if (isLineDrawing(picture)) picture = { ...pixels(LONGEST_LINES / longest), lines: true };
  const worker = new Worker(new URL("treat-worker.js", import.meta.url), { type: "module" });
  try {
    const { drawings, small } = await new Promise((resolve, reject) => {
      worker.onmessage = ({ data: message }) => (message.drawings ? resolve(message) : reject(new Error(message.error)));
      worker.onerror = (event) => reject(new Error(event.message ?? "The treatment stopped"));
      worker.postMessage(picture, [picture.data.buffer]);
    });
    Object.assign(canvas, { width: small.width, height: small.height });
    ctx.putImageData(new ImageData(small.data, small.width, small.height), 0, 0);
    return { id: `my-${crypto.randomUUID()}`, addedAt: Date.now(), drawings, thumb: await asJpeg(canvas, 0.75) };
  } finally { worker.terminate(); }
}
