// One drawing being coloured in: the rules, without anything about screen or storage. docs/SPEC.md describes them.

const integer = (n, low, high) => Number.isInteger(n) && n >= low && n <= high;
const need = (condition, what) => { if (!condition) throw new Error(`Not a drawing: ${what}`); };
const isColour = (c) => typeof c === "string" && /^#[0-9a-f]{6}$/.test(c);

/** Checks a drawing from a file, which may be damaged or from anywhere. Returns it, or throws. */
export function checkedDrawing(d) {
  need(d?.format === 1 && integer(d.level, d.ink ? 0 : 1, d.ink ? 0 : 3) && integer(d.width, 100, 8192) && integer(d.height, 100, 8192), "head");
  need(Array.isArray(d.palette) && integer(d.palette.length, 1, 255) && d.palette.every(isColour), "palette");
  const isLine = (l) => Array.isArray(l) && l.length >= 4 && l.length % 2 === 0 && l.length < 200_000 && l.every((n) => integer(n, -8192, 8192));
  need(Array.isArray(d.lines) && d.lines.length < 20_000 && d.lines.every(isLine), "lines");
  need(d.ink === undefined || (Array.isArray(d.ink) && d.ink.length < 50_000 && d.ink.every(isLine)), "ink");
  need(Array.isArray(d.areas) && integer(d.areas.length, 1, 5000), "areas");
  for (const area of d.areas) {
    need(Array.isArray(area) && integer(area[0], 0, d.palette.length - 1), "colour");
    need(Array.isArray(area[1]) && area[1].length && area[1].every((r) => Array.isArray(r) && r.length && r.every((n) => integer(n, -d.lines.length, d.lines.length - 1))), "ring");
    need(Array.isArray(area[2]) && area[2].length >= 3 && area[2].length % 3 === 0 && area[2].every((n) => integer(n, 0, 8192)), "label");
  }
  return d;
}

export class Game {
  /** `mode` is "numbers", where each area has its colour, or "free". */
  static create({ picture, drawing, mode }) { return new Game({ version: 1, picture, drawing, mode, steps: [], hints: 0, seconds: 0 }); }

  /** Continues from what `toJSON` gave. Throws when that is not usable. */
  constructor({ version, picture, drawing, mode, steps, hints, seconds }) {
    need(version === 1 && typeof picture === "string" && picture && ["numbers", "free"].includes(mode) && !(drawing?.ink && mode !== "free"), "game");
    need(integer(hints, 0, 1e6) && Number.isFinite(seconds) && seconds >= 0 && Array.isArray(steps) && steps.length < 200_000, "progress");
    Object.assign(this, { picture, drawing: checkedDrawing(drawing), mode, hints, seconds, steps: [], undone: [] });
    this.colours = drawing.areas.map(() => null);
    this.left = drawing.palette.map(() => 0);
    this.sizes = drawing.palette.map(() => 0);
    for (const [colour] of drawing.areas) { this.left[colour]++; this.sizes[colour]++; }
    for (const step of steps) {
      if (mode === "numbers") need(integer(step, 0, drawing.areas.length - 1) && this.fill(step, drawing.areas[step][0]), "step");
      else {
        need(Array.isArray(step) && integer(step[0], 0, drawing.areas.length - 1) && (step[1] === null || isColour(step[1])), "step");
        this.paint(step[0], step[1]);
      }
    }
  }
  toJSON() { const { picture, drawing, mode, steps, hints, seconds } = this; return { version: 1, picture, drawing, mode, steps, hints, seconds }; }

  get free() { return this.mode === "free"; }
  get total() { return this.colours.length; }
  get filled() { return this.colours.reduce((n, c) => n + (c !== null), 0); }
  get progress() { return this.filled / this.total; }
  /** Free colouring is complete when the player says so. */
  get isComplete() { return !this.free && this.left.every((n) => n === 0); }

  // By numbers. Steps are the areas in the order in which they were filled.

  /** Fills an area with the palette's colour of this number. Returns whether that was right and new. */
  fill(area, number) {
    if (this.free || this.colours[area] !== null || this.drawing.areas[area]?.[0] !== number) return false;
    this.colours[area] = this.drawing.palette[number];
    this.left[number]--;
    this.steps.push(area);
    return true;
  }
  /** The next colour with something left to do after `number`, or null. */
  nextColour(number = -1) {
    const n = this.left.length;
    for (let i = 1; i <= n; i++) if (this.left[(number + i + n) % n]) return (number + i + n) % n;
    return null;
  }
  /** An unfilled area of this colour, the smallest, since that is the hardest to find. Counts as a hint. */
  hint(number) {
    let best = null;
    this.drawing.areas.forEach(([colour, , labels], area) => { if (colour === number && this.colours[area] === null && (best === null || labels[2] < this.drawing.areas[best][2][2])) best = area; });
    if (best !== null) this.hints++;
    return best;
  }

  // Free. Steps are [area, colour or null for none].

  paint(area, colour) {
    if (!this.free || this.colours[area] === colour) return false;
    this.steps.push([area, colour]);
    this.colours[area] = colour;
    this.undone = [];
    return true;
  }
  /** Takes back the last step. Returns the area that changed, or null. */
  undo() {
    if (!this.free || !this.steps.length) return null;
    const step = this.steps.pop(), [area] = step;
    this.undone.push(step);
    this.colours[area] = this.steps.findLast(([a]) => a === area)?.[1] ?? null;
    return area;
  }
  redo() {
    const step = this.undone.pop();
    if (!step) return null;
    this.steps.push(step);
    [, this.colours[step[0]]] = step;
    return step[0];
  }

  /** The filled areas with their final colours, in the order in which they got them: for the replay. */
  history() {
    if (!this.free) return this.steps.map((area) => [area, this.colours[area]]);
    const last = new Map();
    for (const [area] of this.steps) { last.delete(area); if (this.colours[area] !== null) last.set(area, this.colours[area]); }
    return [...last];
  }
}
