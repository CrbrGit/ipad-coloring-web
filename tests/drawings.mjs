// A photo for tests, and the check that a drawing is complete.
import assert from "node:assert/strict";

/** A made-up landscape: sky with a sun, hills, a lake, and noise as a camera adds it. */
export function photo(width = 640, height = 480, noise = 14) {
  const data = new Uint8Array(width * height * 4);
  let seed = 1;
  const rough = () => { seed = Math.imul(seed, 1103515245) + 12345 | 0; return ((seed >>> 16 & 255) / 255 - 0.5) * noise; };
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const hill = height * (0.55 + 0.1 * Math.sin(x / 70)), lake = Math.hypot((x - width * 0.6) / 1.8, y - height * 0.85) < height * 0.1, sun = Math.hypot(x - width * 0.2, y - height * 0.2) < height * 0.09;
    const c = sun ? [250, 210, 60] : y < hill ? [110 + y / 3, 170, 235] : lake ? [50, 90, 170] : (x >> 6) + (y >> 6) & 1 ? [70, 130, 50] : [130, 160, 70];
    c.forEach((v, j) => { data[(y * width + x) * 4 + j] = Math.max(0, Math.min(255, v + rough())); });
  }
  return { data, width, height };
}

/** The points of ring `ring`, in order. */
function points(drawing, ring) {
  return ring.flatMap((n) => {
    const line = drawing.lines[n < 0 ? ~n : n], result = [[line[0], line[1]]];
    for (let i = 2; i < line.length; i += 2) result.push([result.at(-1)[0] + line[i], result.at(-1)[1] + line[i + 1]]);
    return n < 0 ? result.reverse() : result;
  });
}
const inside = (rings, x, y) => rings.reduce((odd, ring) => {
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) if (ring[i][1] > y !== ring[j][1] > y && x < (ring[j][0] - ring[i][0]) * (y - ring[i][1]) / (ring[j][1] - ring[i][1]) + ring[i][0]) odd = !odd;
  return odd;
}, false);
const size = (ring) => ring.reduce((s, [x, y], i) => { const [u, v] = ring[(i + 1) % ring.length]; return s + (x * v - u * y) / 2; }, 0);

/** Whether a drawing is complete and correct. */
export function check(drawing) {
  let covered = 0, outside = 0;
  const used = new Set(), seen = new Map();
  for (const [colour, rings, labels] of drawing.areas) {
    assert.ok(colour >= 0 && colour < drawing.palette.length);
    used.add(colour);
    const shapes = rings.map((ring) => {
      ring.forEach((n, i) => {
        seen.set(n, (seen.get(n) ?? 0) + 1);
        const own = points(drawing, [n]), next = points(drawing, [ring[(i + 1) % ring.length]]);
        assert.deepEqual(own.at(-1), next[0], "each line begins where the one before ends");
      });
      return points(drawing, ring);
    });
    covered += shapes.reduce((s, r) => s + size(r), 0);
    assert.ok(labels.length >= 3 && labels.length % 3 === 0);
    for (let i = 0; i < labels.length; i += 3) if (!inside(shapes, labels[i], labels[i + 1])) outside++;
  }
  assert.ok([...seen.values()].every((n) => n === 1), "each side of a line belongs to one area");
  assert.equal(used.size, drawing.palette.length, "every colour is needed");
  assert.equal(new Set(drawing.palette).size, drawing.palette.length, "no colour twice");
  assert.equal(Math.round(Math.abs(covered)), drawing.width * drawing.height, "the areas cover the page exactly, without gaps");
  assert.equal(outside, 0, `${outside} numbers outside their area`);
}

/** A made-up page of a colouring book: a house, a sun and a fence, with a gap of two pixels in one line, on slightly shaded paper. */
export function page(width = 1600, height = 1200) {
  const data = new Uint8Array(width * height * 4), black = new Uint8Array(width * height);
  const line = (x0, y0, x1, y1, r = 3) => { const n = Math.ceil(Math.hypot(x1 - x0, y1 - y0)); for (let i = 0; i <= n; i++) for (let v = -r; v <= r; v++) for (let u = -r; u <= r; u++) if (u * u + v * v <= r * r) { const x = Math.round(x0 + (x1 - x0) * i / n) + u, y = Math.round(y0 + (y1 - y0) * i / n) + v; if (x >= 0 && y >= 0 && x < width && y < height) black[y * width + x] = 1; } };
  const path = (...p) => { for (let i = 2; i < p.length; i += 2) line(p[i - 2], p[i - 1], p[i], p[i + 1]); };
  path(400, 1000, 400, 500, 1000, 500, 1000, 1000, 400, 1000); path(400, 500, 700, 250, 1000, 500);
  path(480, 600, 640, 600, 640, 760, 480, 760, 480, 600); path(560, 600, 560, 760); path(760, 1000, 760, 700, 900, 700, 900, 1000);
  for (let i = 0; i < 48; i++) line(1300 + 120 * Math.cos(i * Math.PI / 24), 250 + 120 * Math.sin(i * Math.PI / 24), 1300 + 120 * Math.cos((i + 1) * Math.PI / 24), 250 + 120 * Math.sin((i + 1) * Math.PI / 24));
  for (let x = 1060; x < 1560; x += 80) path(x, 1000, x, 800, x + 50, 800, x + 50, 1000, x, 1000);
  // The gap, in the wall of the house.
  for (let y = 880; y < 882; y++) for (let x = 990; x < 1010; x++) black[y * width + x] = 0;
  for (let i = 0; i < black.length; i++) { const paper = 250 - 60 * (i % width) / width; data.set(black[i] ? [30, 30, 34] : [paper, paper - 2, paper - 6], i * 4); }
  return { data, width, height };
}
