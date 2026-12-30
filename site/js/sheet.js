// The page on the screen: drawing it, moving and zooming it, finding what was tapped. Knows nothing about storage or menus.
import { LINE, outline, paint, rendered } from "./drawing.js";

const clamp = (value, low, high) => Math.min(Math.max(value, low), high);
const WHOLE = 2048, TAP = 9, HOLD = 480, SPREAD = 300;
/** Largest zoom compared with the whole page. The narrowest areas of a hard drawing then are about 2 cm wide. */
const CLOSEST = 14;

export class Sheet {
  /**
   * `freeArea(width, height)` gives the part of the screen that nothing covers. `onTap(x, y, reach)` and `onHold` get points
   * of the drawing and how far a finger may miss. `chosen()` is the colour number to mark, or null.
   */
  constructor(canvas, { game, shapes, table, freeArea, chosen, onTap, onHold }) {
    Object.assign(this, { canvas, game, shapes, table, freeArea, chosen, onTap, onHold });
    this.ctx = canvas.getContext("2d");
    // Two pictures in reserve: the whole page, always there, and the last exact view, moved along until the next one is ready.
    this.whole = rendered(shapes, game.colours, Math.min(WHOLE, Math.max(shapes.width, shapes.height)), true);
    this.still = document.createElement("canvas");
    this.stillView = null;
    this.view = { x: 0, y: 0, zoom: 1 };
    this.spreading = [];
    this.pointers = new Map();
    this.abort = new AbortController();
    const on = (target, type, handler, options) => target.addEventListener(type, handler, { signal: this.abort.signal, ...options });
    on(canvas, "pointerdown", (e) => this.down(e));
    on(canvas, "pointermove", (e) => this.move(e));
    on(canvas, "pointerup", (e) => this.up(e));
    on(canvas, "pointercancel", (e) => { this.pointers.delete(e.pointerId); this.press = null; });
    on(canvas, "wheel", (e) => { e.preventDefault(); if (this.locked) return; this.flight = null; this.zoomAt(e.clientX, e.clientY, this.view.zoom * Math.exp(-e.deltaY * 0.002)); }, { passive: false });
    on(window, "resize", () => this.resize());
    this.resize();
  }
  close() { this.closed = true; this.abort.abort(); clearTimeout(this.holding); clearTimeout(this.waiting); for (const c of [this.whole, this.still]) c.width = c.height = 0; }

  resize() {
    if (this.closed) return;
    this.ratio = Math.min(devicePixelRatio || 1, 2);
    this.width = this.canvas.clientWidth;
    this.height = this.canvas.clientHeight;
    for (const c of [this.canvas, this.still]) { c.width = Math.round(this.width * this.ratio); c.height = Math.round(this.height * this.ratio); }
    this.stillView = null;
    this.fit(false);
  }

  // Where the page is. `view` places unit 0,0 on the screen; `zoom` is screen points per unit.

  get free() { return this.room ?? this.freeArea(this.width, this.height); }
  fitted() {
    const { left, top, right, bottom } = this.free, { width, height } = this.shapes, zoom = Math.min((right - left) / width, (bottom - top) / height);
    return { zoom, x: (left + right - width * zoom) / 2, y: (top + bottom - height * zoom) / 2 };
  }
  fit(slowly = true) { if (slowly) this.fly(this.fitted()); else { this.view = this.fitted(); this.changed(); } }
  /** Keeps the page in reach: whole when it is small, otherwise always in the middle of the screen. */
  held({ x, y, zoom }) {
    const free = this.free, z = clamp(zoom, this.fitted().zoom, this.fitted().zoom * CLOSEST), one = (at, size, low, high) => {
      const middle = (low + high) / 2;
      return size <= high - low ? clamp(at, low, high - size) : clamp(at, Math.min(middle, high) - size, Math.max(middle, low));
    };
    return { zoom: z, x: one(x, this.shapes.width * z, free.left, free.right), y: one(y, this.shapes.height * z, free.top, free.bottom) };
  }
  zoomAt(px, py, zoom) {
    const { x, y, zoom: old } = this.view, z = clamp(zoom, this.fitted().zoom, this.fitted().zoom * CLOSEST);
    this.view = this.held({ zoom: z, x: px - (px - x) * z / old, y: py - (py - y) * z / old });
    this.changed();
  }
  fly(to, time = 420) { this.flight = { from: this.view, to: this.room ? to : this.held(to), start: performance.now(), time }; this.changed(); }
  /** Circles an area, after bringing it to the middle and near enough where needed. */
  show(index) {
    const [x, y, room] = this.shapes.areas[index].labels, { left, top, right, bottom } = this.free, now = this.fitted().zoom;
    const zoom = clamp(Math.max(this.view.zoom, 24 / room), now, now * CLOSEST);
    const px = this.view.x + x * this.view.zoom, py = this.view.y + y * this.view.zoom;
    // Already in view and large enough: the page stays where it is.
    if (zoom > this.view.zoom || px < left + 30 || px > right - 30 || py < top + 30 || py > bottom - 30) this.fly({ zoom, x: (left + right) / 2 - x * zoom, y: (top + bottom) / 2 - y * zoom });
    this.pointer = { x, y, room, start: performance.now() + 300 };
  }

  // Fingers

  point(e) { const r = this.canvas.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }
  unit({ x, y }) { return [(x - this.view.x) / this.view.zoom, (y - this.view.y) / this.view.zoom, 16 / this.view.zoom]; }
  down(e) {
    if (this.locked) return;
    this.canvas.setPointerCapture?.(e.pointerId);
    const p = this.point(e);
    this.pointers.set(e.pointerId, p);
    this.flight = null;
    clearTimeout(this.holding);
    this.press = this.pointers.size === 1 ? { ...p, start: performance.now() } : null;
    if (this.press) this.holding = setTimeout(() => { if (!this.press) return; this.press = null; this.onHold(...this.unit(p)); }, HOLD);
  }
  move(e) {
    const last = this.pointers.get(e.pointerId);
    if (!last || this.locked) return;
    const now = this.point(e);
    // A finger that only trembles does not move the page.
    if (this.press) { if (Math.hypot(now.x - this.press.x, now.y - this.press.y) < TAP) return; this.press = null; clearTimeout(this.holding); }
    this.pointers.set(e.pointerId, now);
    const other = [...this.pointers].find(([id]) => id !== e.pointerId)?.[1];
    if (other) {
      const before = Math.hypot(last.x - other.x, last.y - other.y), after = Math.hypot(now.x - other.x, now.y - other.y);
      const { x, y } = this.view;
      this.view = { ...this.view, x: x + (now.x - last.x) / 2, y: y + (now.y - last.y) / 2 };
      this.zoomAt((now.x + other.x) / 2, (now.y + other.y) / 2, this.view.zoom * (before > 10 ? after / before : 1));
    } else {
      this.view = this.held({ ...this.view, x: this.view.x + now.x - last.x, y: this.view.y + now.y - last.y });
      this.changed();
    }
  }
  up(e) {
    this.pointers.delete(e.pointerId);
    clearTimeout(this.holding);
    if (this.press && !this.locked) this.onTap(...this.unit(this.press));
    this.press = null;
  }
  /** The area meant by a tap: the one hit if it is `wanted`, else the nearest wanted one in reach. */
  meant(x, y, reach, wanted) { return this.shapes.near(this.ctx, x, y, reach, wanted); }
  hit(x, y) { return this.shapes.at(this.ctx, x, y); }

  // Drawing

  /** Call after an area got another colour. With a point, the colour spreads from there. */
  filled(index, at = null) {
    const colour = this.game.colours[index], { box } = this.shapes.areas[index];
    if (!at || this.calm) return this.settle(index);
    const far = Math.max(...[[box.left, box.top], [box.right, box.top], [box.left, box.bottom], [box.right, box.bottom]].map(([x, y]) => Math.hypot(x - at[0], y - at[1])));
    this.spreading = this.spreading.filter((s) => s.index !== index);
    this.spreading.push({ index, colour: colour ?? "#fff", x: at[0], y: at[1], far, start: performance.now() });
    this.changed();
  }
  /** Puts an area's colour into the pictures in reserve. */
  settle(index) {
    const scale = this.whole.width / this.shapes.width, ctx = this.whole.getContext("2d");
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    this.area(ctx, index, scale);
    if (this.stillView) {
      const { x, y, zoom } = this.stillView, r = this.ratio, still = this.still.getContext("2d");
      still.setTransform(zoom * r, 0, 0, zoom * r, x * r, y * r);
      this.area(still, index, zoom * r);
      if (this.game.colours[index] === null) this.stillView = null;
    }
    this.changed();
  }
  area(ctx, index, scale) {
    const area = this.shapes.areas[index];
    paint(ctx, area, this.game.colours[index] ?? "#fff", 0.8 / scale);
    if (this.shapes.ink) {
      // The ink of this part again, since the colour also covered half of the lines around the area.
      const { left, top, right, bottom } = area.box, edge = 2 / scale;
      ctx.save();
      ctx.beginPath(); ctx.rect(left - edge, top - edge, right - left + 2 * edge, bottom - top + 2 * edge); ctx.clip();
      outline(ctx, this.shapes);
      ctx.restore();
      return;
    }
    ctx.strokeStyle = LINE;
    ctx.lineWidth = this.lineWidth(scale);
    ctx.stroke(area.path);
  }
  lineWidth(scale) { return 1.15 * (this.ratio ?? 1) / scale; }
  /** Call when something other than the view changed, such as the chosen colour. */
  redraw() { this.stillView = null; this.changed(); }
  setTable(colour) { this.table = colour; this.redraw(); }

  changed() { if (!this.requested && !this.closed) { this.requested = true; requestAnimationFrame((now) => { this.requested = false; this.frame(now); }); } }
  frame(now) {
    if (this.closed) return;
    if (this.flight) {
      const { from, to, start, time } = this.flight, t = clamp((now - start) / time, 0, 1), k = t * t * (3 - 2 * t);
      // The zoom grows evenly to the eye, and the middle of the screen moves along with it.
      const zoom = from.zoom * (to.zoom / from.zoom) ** k, part = Math.abs(to.zoom - from.zoom) < 1e-6 ? k : (zoom - from.zoom) / (to.zoom - from.zoom);
      this.view = { zoom, x: from.x + (to.x - from.x) * part, y: from.y + (to.y - from.y) * part };
      if (t === 1) this.flight = null; else this.changed();
    }
    const v = this.view, s = this.stillView, same = s && s.x === v.x && s.y === v.y && s.zoom === v.zoom, busy = this.flight || this.pointers.size > 0 && !this.press;
    if (!same && !this.replaying) {
      if (!s && !busy) this.exact();
      else { clearTimeout(this.waiting); this.waiting = setTimeout(() => { if (this.closed) return; this.exact(); this.changed(); }, busy ? 160 : 70); }
    }
    const { ctx, ratio: r, still, stillView, whole, shapes } = this, page = [v.x, v.y, shapes.width * v.zoom, shapes.height * v.zoom];
    ctx.setTransform(r, 0, 0, r, 0, 0);
    ctx.fillStyle = this.table;
    ctx.fillRect(0, 0, this.width, this.height);
    ctx.drawImage(whole, ...page);
    if (stillView && !this.replaying) {
      const k = v.zoom / stillView.zoom;
      ctx.save();
      ctx.beginPath(); ctx.rect(...page); ctx.clip();
      ctx.drawImage(still, v.x - stillView.x * k, v.y - stillView.y * k, this.width * k, this.height * k);
      ctx.restore();
    }
    if (this.spreading.length) {
      const done = [];
      for (const part of this.spreading) {
        const t = (now - part.start) / SPREAD;
        if (t >= 1) { done.push(part); }
        ctx.save();
        ctx.setTransform(v.zoom * r, 0, 0, v.zoom * r, v.x * r, v.y * r);
        ctx.clip(shapes.areas[part.index].path);
        // Colour in motion must not hide the ink.
        if (shapes.ink) ctx.globalCompositeOperation = "multiply";
        ctx.fillStyle = part.colour;
        ctx.beginPath(); ctx.arc(part.x, part.y, part.far * (1 - (1 - clamp(t, 0, 1)) ** 2) + 0.01, 0, 7); ctx.fill();
        ctx.restore();
      }
      if (done.length) { this.spreading = this.spreading.filter((p) => !done.includes(p)); for (const { index } of done) this.settle(index); }
      this.changed();
    }
    if (this.pointer) {
      const t = (now - this.pointer.start) / 1000, { x, y, room } = this.pointer;
      if (t > 2.4) this.pointer = null;
      else if (t > 0) {
        const radius = Math.max(26, room * v.zoom * 1.25) * (1 + 0.12 * Math.sin(t * 8)), at = [v.x + x * v.zoom, v.y + y * v.zoom];
        ctx.setTransform(r, 0, 0, r, 0, 0);
        ctx.globalAlpha = Math.min(1, (2.4 - t) * 2);
        for (const [colour, width] of [["#fff", 8], ["#ff2d55", 4.5]]) { ctx.strokeStyle = colour; ctx.lineWidth = width; ctx.beginPath(); ctx.arc(...at, radius, 0, 7); ctx.stroke(); }
        ctx.globalAlpha = 1;
      }
      this.changed();
    }
  }

  /** Draws the current view exactly, with numbers. */
  exact() {
    clearTimeout(this.waiting);
    const { still, view: { x, y, zoom }, ratio: r, shapes, game } = this, ctx = still.getContext("2d"), scale = zoom * r;
    const marked = this.done ? null : this.chosen(), sees = ({ box }) => box.right * zoom + x > 0 && box.left * zoom + x < this.width && box.bottom * zoom + y > 0 && box.top * zoom + y < this.height;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, still.width, still.height);
    ctx.setTransform(scale, 0, 0, scale, x * r, y * r);
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, shapes.width, shapes.height);
    const visible = shapes.areas.map((area, i) => i).filter((i) => sees(shapes.areas[i]));
    // Those whose colour is just spreading are drawn as before; it is laid over them.
    const spreading = new Set(this.spreading.map((s) => s.index)), colourOf = (i) => (spreading.has(i) ? null : game.colours[i]);
    const mark = marked === null ? null : ctx.createPattern(this.marking(), "repeat");
    mark?.setTransform(new DOMMatrix().scale(1 / scale));
    for (const i of visible) {
      const area = shapes.areas[i];
      if (colourOf(i)) paint(ctx, area, colourOf(i), (this.done ? 1.4 : 0.8) / scale);
      else if (area.colour === marked) { ctx.fillStyle = mark; ctx.fill(area.path); }
    }
    // The finished picture has no outlines any more, but ink stays.
    if (!this.done || shapes.ink) outline(ctx, shapes, this.lineWidth(scale));
    if (!game.free && !this.done) {
      ctx.setTransform(r, 0, 0, r, 0, 0);
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      for (const i of visible) {
        if (colourOf(i)) continue;
        const { colour, labels } = shapes.areas[i], text = String(colour + 1);
        ctx.fillStyle = colour === marked ? "#10131a" : "#565c68";
        for (let l = 0; l < labels.length; l += 3) {
          const size = Math.min(24, labels[l + 2] * zoom * [1.4, 1.15, 0.9][text.length - 1]);
          if (size < 7) continue;
          ctx.font = `${colour === marked ? 700 : 500} ${size}px system-ui, sans-serif`;
          ctx.fillText(text, labels[l] * zoom + x, labels[l + 1] * zoom + y);
        }
      }
    }
    this.stillView = { ...this.view };
  }
  /** Small squares for the areas of the chosen colour. */
  marking() {
    if (!this.squares) {
      const n = 5 * Math.round(this.ratio), ctx = (this.squares = Object.assign(document.createElement("canvas"), { width: 2 * n, height: 2 * n })).getContext("2d");
      ctx.fillStyle = "#eef1f6"; ctx.fillRect(0, 0, 2 * n, 2 * n);
      ctx.fillStyle = "#c3ccda"; ctx.fillRect(0, 0, n, n); ctx.fillRect(n, n, n, n);
    }
    return this.squares;
  }

  // The end

  /** Colours the whole drawing once more in a few seconds, in the order the player did. Ends early after `skip()`. */
  async replay(milliseconds) {
    this.locked = true;
    this.pointer = null;
    this.spreading = [];
    this.pointers.clear();
    this.done = true;
    const steps = this.game.history(), ctx = this.whole.getContext("2d"), scale = this.whole.width / this.shapes.width;
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, this.shapes.width, this.shapes.height);
    outline(ctx, this.shapes, 1.2 / scale);
    if (this.shapes.ink) ctx.globalCompositeOperation = "multiply";
    this.replaying = true;
    this.fly(this.fitted(), 700);
    const start = performance.now() + 500;
    let next = 0;
    while (!this.closed && next < steps.length) {
      await new Promise(requestAnimationFrame);
      const until = this.skipped ? steps.length : Math.ceil(clamp((performance.now() - start) / milliseconds, 0, 1) * steps.length);
      for (; next < until; next++) paint(ctx, this.shapes.areas[steps[next][0]], steps[next][1], 1.4 / scale);
      this.changed();
    }
    ctx.globalCompositeOperation = "source-over";
    this.replaying = false;
    this.redraw();
  }
  skip() { this.skipped = true; }
  /** Leaves room for a message of this height at the bottom, and keeps the whole page visible above it. */
  makeRoom(height) {
    this.room = { left: 14, right: this.width - 14, top: 14, bottom: this.height - height };
    this.fly(this.fitted());
  }
}

/** Shows on a canvas how a drawing was coloured in. */
export function replayOn(canvas, shapes, history, milliseconds) {
  const scale = canvas.width / shapes.width, ctx = canvas.getContext("2d"), start = performance.now();
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  ctx.globalCompositeOperation = "source-over";
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, shapes.width, shapes.height);
  outline(ctx, shapes, 1.2 / scale);
  if (shapes.ink) ctx.globalCompositeOperation = "multiply";
  let next = 0;
  const frame = () => {
    if (!canvas.isConnected) return;
    for (const until = Math.ceil(clamp((performance.now() - start) / milliseconds, 0, 1) * history.length); next < until; next++) paint(ctx, shapes.areas[history[next][0]], history[next][1], 1.4 / scale);
    if (next < history.length) requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}
