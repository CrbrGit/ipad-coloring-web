// Drawings as files and as shapes on a canvas.
import { checkedDrawing } from "./game.js";

async function through(bytes, stream) {
  const writer = stream.writable.getWriter();
  // What goes wrong here also ends the reading below, which reports it.
  writer.write(bytes).catch(() => {});
  writer.close().catch(() => {});
  return new Uint8Array(await new Response(stream.readable).arrayBuffer());
}
/** A drawing as in the files of the library: JSON, compressed (zlib). */
export const pack = (drawing) => through(new TextEncoder().encode(JSON.stringify(drawing)), new CompressionStream("deflate"));
export const unpack = async (bytes) => checkedDrawing(JSON.parse(new TextDecoder().decode(await through(bytes, new DecompressionStream("deflate")))));

/** What a canvas needs to draw it: for each area a path, its box and its numbers' places, and a path with all lines. */
export class Shapes {
  constructor(drawing) {
    const { width, height, palette, lines, areas, ink } = drawing;
    Object.assign(this, { width, height, palette });
    const unfolded = (line) => {
      const result = [line.slice(0, 2)];
      for (let i = 2; i < line.length; i += 2) result.push([result.at(-1)[0] + line[i], result.at(-1)[1] + line[i + 1]]);
      return result;
    }, points = lines.map(unfolded);
    const backwards = points.map((p) => [...p].reverse());
    // Curves through the middles between the points. Backwards the same points give the same curve, so neighbours fit exactly.
    const trace = (path, p) => {
      for (let i = 1; i < p.length - 2; i++) path.quadraticCurveTo(p[i][0], p[i][1], (p[i][0] + p[i + 1][0]) / 2, (p[i][1] + p[i + 1][1]) / 2);
      if (p.length > 2) path.quadraticCurveTo(...p.at(-2), ...p.at(-1)); else path.lineTo(...p[1]);
    };
    this.lines = new Path2D();
    for (const p of points) { this.lines.moveTo(...p[0]); trace(this.lines, p); }
    /** The black of a line drawing, which has no other outlines; null for others. */
    this.ink = ink ? new Path2D() : null;
    for (const line of ink ?? []) { const p = unfolded(line); this.ink.moveTo(...p[0]); trace(this.ink, p); this.ink.closePath(); }
    this.areas = areas.map(([colour, rings, labels]) => {
      const path = new Path2D(), box = { left: Infinity, top: Infinity, right: -Infinity, bottom: -Infinity };
      for (const ring of rings) {
        ring.forEach((n, i) => {
          const p = n < 0 ? backwards[~n] : points[n];
          if (!i) path.moveTo(...p[0]);
          trace(path, p);
          for (const [x, y] of p) { box.left = Math.min(box.left, x); box.right = Math.max(box.right, x); box.top = Math.min(box.top, y); box.bottom = Math.max(box.bottom, y); }
        });
        path.closePath();
      }
      return { colour, path, box, labels };
    });
  }

  /** The area at a point of the drawing, or null. */
  at(ctx, x, y, wanted = () => true) {
    ctx.save();
    ctx.resetTransform();
    const found = this.areas.findIndex(({ path, box }, i) => x >= box.left && x <= box.right && y >= box.top && y <= box.bottom && wanted(i) && ctx.isPointInPath(path, x, y));
    ctx.restore();
    return found < 0 ? null : found;
  }
  /** The nearest area up to `reach` away that is `wanted`, or null: fingers are not exact. */
  near(ctx, x, y, reach, wanted) {
    for (const far of [0, 0.35, 0.7, 1]) {
      for (let i = 0; i < (far ? 12 : 1); i++) {
        const found = this.at(ctx, x + Math.cos(i * Math.PI / 6) * far * reach, y + Math.sin(i * Math.PI / 6) * far * reach, wanted);
        if (found !== null) return found;
      }
    }
    return null;
  }
}

/** Fills one area. `line` is one screen pixel in units of the drawing: neighbours overlap a little, which hides the gaps between them. */
export function paint(ctx, area, colour, line) {
  ctx.fillStyle = colour;
  ctx.fill(area.path);
  ctx.strokeStyle = colour;
  ctx.lineWidth = line;
  ctx.stroke(area.path);
}

/** A picture of the drawing as large as wanted: `colours` per area, null for none, and its outlines if `lined`. */
export function rendered(shapes, colours, largest, lined) {
  const scale = largest / Math.max(shapes.width, shapes.height);
  const canvas = Object.assign(document.createElement("canvas"), { width: Math.round(shapes.width * scale), height: Math.round(shapes.height * scale) }), ctx = canvas.getContext("2d");
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.scale(scale, scale);
  shapes.areas.forEach((area, i) => { if (colours[i]) paint(ctx, area, colours[i], 1.4 / scale); });
  if (lined || shapes.ink) outline(ctx, shapes, 1.2 / scale);
  return canvas;
}
export const LINE = "rgb(60 64 72 / .62)";
/** The outlines of all areas, or the ink of a line drawing. */
export function outline(ctx, shapes, width) {
  if (shapes.ink) { ctx.fillStyle = "#1b1b1f"; ctx.fill(shapes.ink, "evenodd"); return; }
  ctx.strokeStyle = LINE;
  ctx.lineWidth = width;
  ctx.lineJoin = "round";
  ctx.stroke(shapes.lines);
}

export async function asJpeg(canvas, quality = 0.9) {
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", quality));
  canvas.width = canvas.height = 0;
  if (!blob) throw new Error("Not encoded");
  return blob;
}
