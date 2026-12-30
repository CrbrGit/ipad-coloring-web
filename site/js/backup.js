import { pack, unpack } from "./drawing.js";
import { cleaned, settings } from "./settings.js";
import { revived, store } from "./store.js";

const FORMAT = "coloring-backup";

// Bytes as text, in parts because a call takes only so many values.
function toText(bytes) {
  const all = new Uint8Array(bytes);
  let text = "";
  for (let i = 0; i < all.length; i += 0x8000) text += String.fromCharCode(...all.subarray(i, i + 0x8000));
  return btoa(text);
}
const fromText = (text) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0));
const orNull = (bytes) => (bytes ? toText(bytes) : null);

export async function createBackup() {
  const { games, finished, photos } = await store.everything();
  const plain = (record) => ({ ...record, drawing: toText(record.drawing), thumb: orNull(record.thumb) });
  const content = {
    format: FORMAT, version: 1, settings, games: games.map(plain), finished: finished.map(plain),
    photos: photos.map((p) => ({ ...p, thumb: orNull(p.thumb), drawings: Object.fromEntries(Object.entries(p.drawings).map(([level, bytes]) => [level, toText(bytes)])) })),
  };
  const now = new Date(), day = [now.getFullYear(), now.getMonth() + 1, now.getDate()].map((n) => String(n).padStart(2, "0")).join("-");
  return new File([JSON.stringify(content)], `coloring-${day}.json`, { type: "application/json" });
}

const number = (n) => typeof n === "number" && Number.isFinite(n) && n >= 0;
const name = (id) => typeof id === "string" && /^[a-z0-9-]{1,80}$/.test(id);
/** A JPEG as bytes, or null. */
const thumb = (text) => { const bytes = typeof text === "string" ? fromText(text) : []; return bytes[0] === 0xff && bytes[1] === 0xd8 ? bytes.buffer : null; };

/** Reads a backup file and keeps only what is usable. Throws when it is no backup at all. */
export async function readBackup(file) {
  const content = JSON.parse(await file.text());
  if (content?.format !== FORMAT || content.version !== 1 || ![content.games, content.finished, content.photos].every(Array.isArray)) throw new Error("No backup");
  /** Plays the steps again, so that what is stored always follows the rules. */
  const checked = async (r) => {
    if (!name(r?.picture)) return null;
    try {
      const drawing = fromText(r.drawing), game = await revived({ ...r, drawing });
      return { game, record: { picture: game.picture, mode: game.mode, level: game.drawing.level, areas: game.total, steps: game.steps, hints: game.hints, seconds: game.seconds, drawing, thumb: thumb(r.thumb) } };
    } catch { return null; }
  };
  const games = [], finished = [], photos = [];
  for (const g of content.games) { const c = number(g?.updatedAt) && await checked(g); if (c) games.push({ ...c.record, progress: c.game.progress, updatedAt: g.updatedAt }); }
  for (const f of content.finished) { const c = number(f?.finishedAt) && name(f.id) && await checked(f); if (c) finished.push({ ...c.record, id: f.id, finishedAt: f.finishedAt }); }
  for (const p of content.photos) {
    if (!name(p?.id) || !p.id.startsWith("my-") || !number(p.addedAt)) continue;
    try {
      const drawings = {}, small = thumb(p.thumb);
      for (const level of [0, 1, 2, 3]) if (p.drawings[level]) drawings[level] = (await pack(await unpack(fromText(p.drawings[level])))).buffer;
      if (small && Object.keys(drawings).length) photos.push({ id: p.id, addedAt: p.addedAt, thumb: small, drawings });
    } catch { /* Not a drawing. */ }
  }
  return { games, finished, photos, settings: cleaned(content.settings) };
}
