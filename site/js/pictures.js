// Finds the pictures to colour in: part of the app, from the server's library (see library/), or the player's own. Own ones have ids starting with "my-".
import { asJpeg, unpack } from "./drawing.js";
import { store } from "./store.js";
import { date, language, t } from "./texts.js";

const bundled = await fetch("data/catalog.json").then((r) => r.json());
/** Everything to choose from. Changes when the library does. */
export const catalog = [];
/** Also the pictures no longer offered, but still needed for a puzzle or a result. They are marked `gone`. */
export const known = new Map();
function offer(library) {
  known.clear();
  for (const p of [...library.map((p) => ({ ...p, library: true })), ...bundled]) known.set(p.id, p);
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
    author: short(p.author, 300), source: short(p.source, 300), license: short(p.license, 300), areas: Array.isArray(p.areas) ? p.areas.slice(0, 3).map(Number) : [], ...p.lines === true ? { lines: true } : {}, ...p.gone === true ? { gone: true } : {},
  }));
}

/** Takes over the server's current list. Returns whether anything changed. Without one, or offline, the last list stays. */
export async function refreshLibrary() {
  let fresh;
  try {
    const response = await fetch(`${LIST}?now=${Date.now()}`, { cache: "no-store", signal: AbortSignal.timeout(10_000) });
    if (!response.ok) return false;
    fresh = checked(await response.json());
  } catch { return false; }
  const ids = new Set(fresh.map((p) => p.id)), used = new Set([...await store.games(), ...await store.finished()].map((r) => r.picture));
  const before = [...known.values()].filter((p) => p.library).map(({ library, ...p }) => p);
  const list = [...fresh, ...before.filter((p) => !ids.has(p.id) && used.has(p.id)).map((p) => ({ ...p, gone: true }))];
  if (JSON.stringify(list) === JSON.stringify(before)) return false;
  offer(list);
  try { await (await libraryStore())?.put(LIST, Response.json({ format: 1, pictures: list })); } catch { /* Read again next time. */ }
  return true;
}

try { offer(checked(await (await (await libraryStore()).match(LIST)).json())); } catch { offer([]); }

export const isOwn = (id) => id.startsWith("my-");
export const exists = (id, photos) => known.has(id) || photos.some((p) => p.id === id);
export const LEVELS = [1, 2, 3];
const drawingUrl = ({ id, version, library }, level) => `${library ? "library/" : ""}drawings/${id}-${level}.bin?v=${version}`;
/** A line drawing has only one version. */
const levelsOf = (picture) => (picture.lines ? [0] : LEVELS);
/** The addresses of a picture's drawings, from easy to hard. */
export const drawingUrls = (picture) => levelsOf(picture).map((level) => drawingUrl(picture, level));
export const thumbUrl = ({ id, version, library }) => (library ? `library/thumbs/${id}.jpg?v=${version}` : `thumbs/${id}.jpg`);
export const title = (id) => (isOwn(id) ? t("My picture") : known.get(id)?.title[language] ?? known.get(id)?.title.en ?? t("Picture"));
export const photoTitle = (photo) => date(photo.addedAt, { dateStyle: "medium" });

const urls = new Map();
/** Address of a file on this device, valid until `forget`. */
export function urlOf(key, file) {
  if (!urls.has(key) && file) urls.set(key, URL.createObjectURL(file));
  return urls.get(key) ?? "";
}
export function forget(key) { URL.revokeObjectURL(urls.get(key)); urls.delete(key); }
/** Address of the small, coloured version. */
export const thumbnail = (id, photos) => (isOwn(id) ? urlOf(id, photos.find((p) => p.id === id)?.thumb) : known.has(id) ? thumbUrl(known.get(id)) : "");

/** The drawings of a picture by level, only 0 for a line drawing, or null when they are neither stored nor reachable. Those fetched for this are stored. */
export async function drawingsOf(id) {
  try {
    if (isOwn(id)) return await opened((await store.photo(id)).drawings);
    const kept = await pictureStore();
    return await opened(Object.fromEntries(await Promise.all(levelsOf(known.get(id)).map(async (level) => {
      const url = drawingUrl(known.get(id), level), found = await kept?.match(url), response = found ?? await fetch(url, { signal: AbortSignal.timeout(15_000) });
      if (!response.ok) throw new Error(`${url}: ${response.status}`);
      if (kept && !found) await kept.put(url, response.clone()).catch(() => {});
      return [level, await response.arrayBuffer()];
    }))));
  } catch (error) { console.warn(error); return null; }
}
const opened = async (files) => Object.fromEntries(await Promise.all(Object.entries(files).map(async ([level, file]) => [level, await unpack(file)])));

/** Ids of the pictures whose drawings are on this device. */
export async function storedPictures() {
  const keys = await (await pictureStore())?.keys() ?? [];
  return new Set(keys.map(({ url }) => url.match(/\/drawings\/(.+)-[03]\.bin/)?.[1]));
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

/** Makes the drawings of an own picture, in a process of its own so that the page stays usable. `part` is what to use of it. */
export async function ownPicture(image, part, progress = () => {}) {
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
      worker.onmessage = ({ data: message }) => (message.drawings ? resolve(message) : message.error ? reject(new Error(message.error)) : progress(message.progress));
      worker.onerror = (event) => reject(new Error(event.message ?? "The treatment stopped"));
      worker.postMessage(picture, [picture.data.buffer]);
    });
    Object.assign(canvas, { width: small.width, height: small.height });
    ctx.putImageData(new ImageData(small.data, small.width, small.height), 0, 0);
    return { id: `my-${crypto.randomUUID()}`, addedAt: Date.now(), drawings, thumb: await asJpeg(canvas, 0.75) };
  } finally { worker.terminate(); }
}
