// Turns a photo into a drawing to colour in. Plain calculation without any browser feature: the same file runs in the browser
// (own photos), in the server's container and later in the iPad app. The same pixels always give the same drawing.
// docs/SPEC.md describes the result.

/** The picture is worked on at this size. Coordinates in the drawing are in quarters of these pixels. */
export const LONGEST = 1024;
export const UNITS = 4;
/** Raise when drawings come out differently: the container then makes all of its own again. */
export const EDITION = 4;
/** How much the photo is evened out first. */
const SIGMA = 7;
/**
 * Most colours, how different they are at least, for how many places each should be used, most areas, half the width of the narrowest
 * area, how similar neighbours are joined in any case, steps of rounding and smoothing of the outlines.
 */
const DRAWN = { colours: 60, different: 8.5, uses: 4, most: 1200, narrowest: 3, similar: 5, steps: 2, soft: 1.1 };
/** Easy, medium or hard, announced by the number of colours. */
export const levelOf = (colours) => (colours < 25 ? 1 : colours <= 45 ? 2 : 3);

/** Numbers that look random but are always the same (mulberry32). */
function random(seed) {
  return () => {
    seed = seed + 0x6d2b79f5 | 0;
    let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

// Colours as people see them: L lightness, a green to red, b blue to yellow. Distances then match what the eye notices.
function toLab(data, count) {
  const linear = Float32Array.from({ length: 256 }, (_, i) => { const v = i / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
  const root = (v) => (v > 0.008856 ? Math.cbrt(v) : 7.787 * v + 16 / 116);
  const L = new Float32Array(count), A = new Float32Array(count), B = new Float32Array(count);
  for (let i = 0, p = 0; i < count; i++, p += 4) {
    const r = linear[data[p]], g = linear[data[p + 1]], b = linear[data[p + 2]];
    const x = root((0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.9505), y = root(0.2126 * r + 0.7152 * g + 0.0722 * b), z = root((0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.089);
    L[i] = 116 * y - 16; A[i] = 500 * (x - y); B[i] = 200 * (y - z);
  }
  return [L, A, B];
}
function toHex([l, a, b]) {
  const y = (l + 16) / 116, x = y + a / 500, z = y - b / 200, cube = (v) => (v ** 3 > 0.008856 ? v ** 3 : (v - 16 / 116) / 7.787);
  const X = 0.9505 * cube(x), Y = cube(y), Z = 1.089 * cube(z);
  return `#${[3.2406 * X - 1.5372 * Y - 0.4986 * Z, -0.9689 * X + 1.8758 * Y + 0.0415 * Z, 0.0557 * X - 0.204 * Y + 1.057 * Z].map((v) => {
    const c = Math.min(1, Math.max(0, v)), s = c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055;
    return Math.round(s * 255).toString(16).padStart(2, "0");
  }).join("")}`;
}

/** Evens out texture but keeps edges: neighbours further and further away count, if their colour is similar. */
function smooth([L, A, B], width, height, sigma) {
  const KERNEL = [1 / 16, 1 / 4, 3 / 8, 1 / 4, 1 / 16], table = new Float32Array(1024), most = 9 * sigma * sigma;
  for (let i = 0; i < 1024; i++) table[i] = Math.exp(-(i / 1024) * 4.5);
  const factor = 1023 / most;
  for (const step of [1, 2, 4, 8]) {
    const l2 = new Float32Array(L.length), a2 = new Float32Array(L.length), b2 = new Float32Array(L.length);
    for (let y = 0, i = 0; y < height; y++) {
      for (let x = 0; x < width; x++, i++) {
        const l = L[i], a = A[i], b = B[i];
        let sl = 0, sa = 0, sb = 0, sum = 0;
        for (let v = -2; v <= 2; v++) {
          const yy = y + v * step;
          if (yy < 0 || yy >= height) continue;
          const row = yy * width, kv = KERNEL[v + 2];
          for (let u = -2; u <= 2; u++) {
            const xx = x + u * step;
            if (xx < 0 || xx >= width) continue;
            const j = row + xx, dl = L[j] - l, da = A[j] - a, db = B[j] - b, d = dl * dl + da * da + db * db;
            if (d >= most) continue;
            const w = kv * KERNEL[u + 2] * table[d * factor | 0];
            sl += w * L[j]; sa += w * A[j]; sb += w * B[j]; sum += w;
          }
        }
        l2[i] = sl / sum; a2[i] = sa / sum; b2[i] = sb / sum;
      }
    }
    L = l2; A = a2; B = b2;
  }
  return [L, A, B];
}

// Lightness counts a little less than colour: a shadow on a wall is still the wall.
const WL = 0.7, WC = 1.25;
const apart = (p, q) => ((p[0] - q[0]) * WL) ** 2 + ((p[1] - q[1]) * WC) ** 2 + ((p[2] - q[2]) * WC) ** 2;

/** The `k` colours that describe weighted `points` best. */
function palette(points, weights, k, next) {
  const total = weights.reduce((s, w) => s + w, 0), centres = [];
  const near = new Float64Array(points.length).fill(Infinity);
  let at = next() * total, first = 0;
  while (first < points.length - 1 && (at -= weights[first]) > 0) first++;
  centres.push(points[first]);
  while (centres.length < k) {
    let sum = 0;
    for (let i = 0; i < points.length; i++) { near[i] = Math.min(near[i], apart(points[i], centres.at(-1))); sum += near[i] * weights[i]; }
    if (sum < 1e-6) break;
    let left = next() * sum, i = 0;
    while (i < points.length - 1 && (left -= near[i] * weights[i]) > 0) i++;
    centres.push(points[i]);
  }
  for (let round = 0; round < 25; round++) {
    const sums = centres.map(() => [0, 0, 0, 0]);
    for (let i = 0; i < points.length; i++) {
      const s = sums[closest(points[i], centres)], w = weights[i], p = points[i];
      s[0] += p[0] * w; s[1] += p[1] * w; s[2] += p[2] * w; s[3] += w;
    }
    let moved = 0;
    sums.forEach((s, c) => { if (!s[3]) return; const now = [s[0] / s[3], s[1] / s[3], s[2] / s[3]]; moved = Math.max(moved, apart(now, centres[c])); centres[c] = now; });
    if (moved < 0.05) break;
  }
  return centres;
}
function closest(p, centres) {
  let best = 0, distance = Infinity;
  for (let c = 0; c < centres.length; c++) { const d = apart(p, centres[c]); if (d < distance) { distance = d; best = c; } }
  return best;
}

/** Gives every pixel at a border the value most common around it, several times: outlines get rounder, crumbs vanish. */
function rounded(map, width, height, radius, times) {
  const around = [];
  for (let y = -radius; y <= radius; y++) for (let x = -radius; x <= radius; x++) if (x * x + y * y <= radius * radius + 1) around.push([x, y]);
  const counts = new Map();
  for (let turn = 0; turn < times; turn++) {
    const now = Int32Array.from(map);
    for (let y = 0, i = 0; y < height; y++) {
      for (let x = 0; x < width; x++, i++) {
        const own = map[i];
        if (!((x > 0 && map[i - 1] !== own) || (x < width - 1 && map[i + 1] !== own) || (y > 0 && map[i - width] !== own) || (y < height - 1 && map[i + width] !== own))) continue;
        counts.clear();
        let best = own, most = 0;
        for (const [u, v] of around) {
          const xx = x + u, yy = y + v;
          if (xx < 0 || yy < 0 || xx >= width || yy >= height) continue;
          const value = map[yy * width + xx], n = (counts.get(value) ?? 0) + 1;
          counts.set(value, n);
          if (n > most || (n === most && value === own)) { most = n; best = value; }
        }
        now[i] = best;
      }
    }
    map = now;
  }
  return map;
}

/** Numbers the connected areas of equal value. */
function connected(map, width, height) {
  const areas = new Int32Array(map.length).fill(-1), stack = new Int32Array(map.length);
  let count = 0;
  for (let start = 0; start < map.length; start++) {
    if (areas[start] >= 0) continue;
    const value = map[start];
    let top = 0;
    stack[top++] = start;
    areas[start] = count;
    const visit = (j) => { if (areas[j] < 0 && map[j] === value) { areas[j] = count; stack[top++] = j; } };
    while (top) {
      const i = stack[--top], x = i % width;
      if (x > 0) visit(i - 1);
      if (x < width - 1) visit(i + 1);
      if (i >= width) visit(i - width);
      if (i < map.length - width) visit(i + width);
    }
    count++;
  }
  return { areas, count };
}

/** Distance of every pixel to the next other area or the edge of the picture, in thirds of a pixel. */
function depths(areas, width, height) {
  const d = new Int32Array(areas.length).fill(1 << 28);
  for (let y = 0, i = 0; y < height; y++) {
    for (let x = 0; x < width; x++, i++) {
      const a = areas[i];
      if (x === 0 || y === 0 || x === width - 1 || y === height - 1 || areas[i - 1] !== a || areas[i + 1] !== a || areas[i - width] !== a || areas[i + width] !== a) d[i] = 2;
      else d[i] = Math.min(d[i - 1] + 3, d[i - width] + 3, d[i - width - 1] + 4, d[i - width + 1] + 4);
    }
  }
  for (let y = height - 2; y > 0; y--) {
    for (let x = width - 2, i = y * width + x; x > 0; x--, i--) d[i] = Math.min(d[i], d[i + 1] + 3, d[i + width] + 3, d[i + width + 1] + 4, d[i + width - 1] + 4);
  }
  return d;
}

class Heap {
  items = [];
  push(item) {
    const h = this.items;
    let i = h.push(item) - 1;
    while (i > 0) { const up = i - 1 >> 1; if (h[up].key <= item.key) break; h[i] = h[up]; i = up; }
    h[i] = item;
  }
  pop() {
    const h = this.items, first = h[0], last = h.pop();
    if (h.length) {
      let i = 0;
      for (;;) {
        let down = 2 * i + 1;
        if (down >= h.length) break;
        if (down + 1 < h.length && h[down + 1].key < h[down].key) down++;
        if (h[down].key >= last.key) break;
        h[i] = h[down]; i = down;
      }
      h[i] = last;
    }
    return first;
  }
}

/** Joins areas with their most similar neighbour: all that are too small, then the least important ones until few enough are left. */
function joined({ areas, count }, lab, width, { most, radius: usual, similar }) {
  const size = new Float64Array(count), colour = Array.from({ length: count }, () => [0, 0, 0]), next = Array.from({ length: count }, () => new Map());
  for (let i = 0; i < areas.length; i++) { const a = areas[i], c = colour[a]; size[a]++; c[0] += lab[0][i]; c[1] += lab[1][i]; c[2] += lab[2][i]; }
  colour.forEach((c, a) => { for (let j = 0; j < 3; j++) c[j] /= size[a]; });
  const touch = (a, b) => { if (a !== b) { next[a].set(b, (next[a].get(b) ?? 0) + 1); next[b].set(a, (next[b].get(a) ?? 0) + 1); } };
  for (let i = 0; i < areas.length; i++) { if ((i + 1) % width) touch(areas[i], areas[i + 1]); if (i + width < areas.length) touch(areas[i], areas[i + width]); }

  // How wide each area is at its widest place, before anything is joined. Joining only makes it wider.
  const deepest = new Float64Array(count), d = depths(areas, width, areas.length / width);
  for (let i = 0; i < areas.length; i++) if (d[i] > deepest[areas[i]]) deepest[areas[i]] = d[i];
  const parent = Int32Array.from({ length: count }, (_, i) => i), version = new Int32Array(count), gone = new Uint8Array(count), heap = new Heap();
  const rate = (a) => {
    let border = 0, best = -1, distance = Infinity;
    for (const n of next[a].values()) border += n;
    for (const [b, n] of next[a]) { const e = Math.sqrt(apart(colour[a], colour[b])) - 0.15 * Math.min(40, 100 * n / border); if (e < distance) { distance = e; best = b; } }
    if (best < 0) return;
    // What stands out, like an eye, may be smaller than a faint shade.
    const seen = Math.sqrt(apart(colour[a], colour[best])), radius = usual * Math.max(0.8, Math.min(1.5, 1.75 - seen / 20)), smallest = (2 * radius) ** 2 * 1.3;
    const small = size[a] < smallest || (deepest[a] / 3 < radius && size[a] / border < radius * 0.8);
    const key = small ? size[a] * 1e-7 : 1 + (Math.sqrt(apart(colour[a], colour[best])) + 4) * Math.sqrt(Math.min(size[a], size[best]));
    heap.push({ key, a, best, version: version[a], small });
  };
  for (let a = 0; a < count; a++) rate(a);
  let left = count;
  while (heap.items.length) {
    const { a, best, version: v, small } = heap.pop();
    if (gone[a] || v !== version[a]) continue;
    if (gone[best]) { version[a]++; rate(a); continue; }
    if (!small && left <= most && apart(colour[a], colour[best]) > similar) continue;
    const [from, to] = size[a] > size[best] ? [best, a] : [a, best], sum = size[from] + size[to];
    for (let j = 0; j < 3; j++) colour[to][j] = (colour[from][j] * size[from] + colour[to][j] * size[to]) / sum;
    size[to] = sum;
    deepest[to] = Math.max(deepest[to], deepest[from]);
    for (const [b, n] of next[from]) {
      next[b].delete(from);
      if (b !== to) { next[to].set(b, (next[to].get(b) ?? 0) + n); next[b].set(to, (next[b].get(to) ?? 0) + n); }
    }
    next[from].clear();
    gone[from] = 1; parent[from] = to; left--; version[to]++;
    rate(to);
  }
  const root = (a) => { while (parent[a] !== a) a = parent[a]; return a; }, names = new Map(), result = new Int32Array(areas.length);
  for (let i = 0; i < areas.length; i++) { const r = root(areas[i]); let n = names.get(r); if (n === undefined) names.set(r, n = names.size); result[i] = n; }
  return { areas: result, count: names.size, colours: [...names.keys()].map((r) => colour[r]), sizes: [...names.keys()].map((r) => size[r]) };
}

/** Orders colours so that similar ones are next to each other, from the lightest. */
function sorted(colours) {
  const left = colours.map((colour, index) => ({ colour, index })), order = [];
  let at = left.reduce((best, c) => (c.colour[0] > best.colour[0] ? c : best));
  while (at) {
    order.push(at.index);
    left.splice(left.indexOf(at), 1);
    const from = at.colour;
    at = left.reduce((best, c) => (!best || apart(from, c.colour) < apart(from, best.colour) ? c : best), null);
  }
  return order;
}

/** Makes dull and dark pictures friendlier: uses the whole range from dark to light and slightly stronger colours. */
function friendly(colours, sizes) {
  const order = colours.map((_, i) => i).sort((i, j) => colours[i][0] - colours[j][0]), all = sizes.reduce((s, n) => s + n, 0);
  const at = (part) => { let sum = 0; for (const i of order) { sum += sizes[i]; if (sum >= part * all) return colours[i][0]; } return 100; };
  const low = at(0.03), high = Math.max(at(0.97), low + 20), to = [Math.min(Math.max(low, 17), 35), Math.max(high, 88)], gain = Math.min(1.5, (to[1] - to[0]) / (high - low));
  const middle = at(0.5) < 40 ? 0.82 : 1;
  return colours.map(([l, a, b]) => {
    const t = Math.max(0, Math.min(1.1, (l - low) * gain / (to[1] - to[0])));
    return [Math.min(98, to[0] + t ** middle * (to[1] - to[0])), a * 1.18, b * 1.18];
  });
}

/** The outlines as lines shared by two areas each, so that neighbours always fit together exactly. */
function outlines(areas, width, height, soft) {
  const W = width + 1, at = (x, y) => (x < 0 || y < 0 || x >= width || y >= height ? -1 : areas[y * width + x]);
  // From each corner of a pixel, bits for the directions in which a border runs: right 1, down 2, left 4, up 8.
  const ways = new Uint8Array(W * (height + 1));
  for (let y = 0; y <= height; y++) {
    for (let x = 0; x <= width; x++) {
      const i = y * W + x;
      if (x < width && at(x, y - 1) !== at(x, y)) { ways[i] |= 1; ways[i + 1] |= 4; }
      if (y < height && at(x - 1, y) !== at(x, y)) { ways[i] |= 2; ways[i + W] |= 8; }
    }
  }
  const STEP = { 1: 1, 2: W, 4: -1, 8: -W }, BACK = { 1: 4, 2: 8, 4: 1, 8: 2 }, single = (bits) => (bits & bits - 1) === 0;
  const isCorner = (i) => { const x = i % W, y = (i - x) / W; return (x === 0 || x === width) && (y === 0 || y === height); };
  const isNode = (i) => { const b = ways[i], pair = b & b - 1; return isCorner(i) || !(pair && single(pair)); };
  const used = new Uint8Array(ways.length), lines = [];
  const follow = (start, way) => {
    const points = [start], x = start % W, y = (start - x) / W;
    // Left and right of the first step.
    const [left, right] = way === 1 ? [at(x, y - 1), at(x, y)] : way === 4 ? [at(x - 1, y), at(x - 1, y - 1)] : way === 2 ? [at(x, y), at(x - 1, y)] : [at(x - 1, y - 1), at(x, y - 1)];
    let i = start;
    for (;;) {
      used[i] |= way;
      i += STEP[way];
      used[i] |= BACK[way];
      points.push(i);
      if (i === start || isNode(i)) break;
      way = ways[i] & ~BACK[way];
    }
    lines.push({ left, right, points });
  };
  for (let i = 0; i < ways.length; i++) if (ways[i] && isNode(i)) for (const way of [1, 2, 4, 8]) if (ways[i] & way && !(used[i] & way)) follow(i, way);
  for (let i = 0; i < ways.length; i++) if (ways[i] && !used[i]) follow(i, ways[i] & -ways[i]);
  return lines.map(({ left, right, points }) => {
    let line = points.map((i) => [i % W, Math.floor(i / W)]);
    if (left < 0 || right < 0) line = [line[0], line.at(-1)];
    else line = simplified(softened(line, soft, isNode(points[0])), 0.3);
    return { left, right, start: points[0], end: points.at(-1), line: line.map(([x, y]) => [Math.round(x * UNITS), Math.round(y * UNITS)]) };
  });
}
/** Takes the steps of the pixels out of a line. Its ends stay, except in a closed one that touches no other line. */
function softened(line, sigma, fixed) {
  const n = line.length - 1, closed = !fixed && line[0][0] === line[n][0] && line[0][1] === line[n][1], reach = Math.ceil(sigma * 2.5);
  if (n < 2) return line;
  const result = [];
  for (let i = 0; i <= n; i++) {
    const span = closed ? Math.min(reach, n >> 1) : Math.min(reach, i, n - i);
    let x = 0, y = 0, sum = 0;
    for (let j = -span; j <= span; j++) { const p = line[closed ? (i + j + n) % n : i + j], w = Math.exp(-j * j / (2 * sigma * sigma)); x += p[0] * w; y += p[1] * w; sum += w; }
    result.push([x / sum, y / sum]);
  }
  return result;
}
/** Leaves out points that hardly matter (Douglas and Peucker). */
function simplified(line, tolerance) {
  const keep = new Uint8Array(line.length), n = line.length - 1, parts = [];
  keep[0] = keep[n] = 1;
  if (line[0][0] === line[n][0] && line[0][1] === line[n][1] && n > 3) { const a = Math.round(n / 3), b = Math.round(2 * n / 3); keep[a] = keep[b] = 1; parts.push([0, a], [a, b], [b, n]); } else parts.push([0, n]);
  while (parts.length) {
    const [from, to] = parts.pop(), [x0, y0] = line[from], dx = line[to][0] - x0, dy = line[to][1] - y0, length = Math.hypot(dx, dy);
    let most = tolerance, at = -1;
    for (let i = from + 1; i < to; i++) {
      const px = line[i][0] - x0, py = line[i][1] - y0, d = length < 1e-6 ? Math.hypot(px, py) : Math.abs(px * dy - py * dx) / length;
      if (d > most) { most = d; at = i; }
    }
    if (at > 0) { keep[at] = 1; parts.push([from, at], [at, to]); }
  }
  return line.filter((_, i) => keep[i]);
}

/** For each area the closed lines around it, as numbers of `lines`; ~n is line n backwards. The area is always on the right. */
function rings(lines, count) {
  const mine = Array.from({ length: count }, () => []);
  lines.forEach(({ left, right, start, end }, n) => { if (right >= 0) mine[right].push({ n, start, end }); if (left >= 0) mine[left].push({ n: ~n, start: end, end: start }); });
  return mine.map((parts) => {
    const from = new Map(), result = [];
    for (const p of parts) { if (!from.has(p.start)) from.set(p.start, []); from.get(p.start).push(p); }
    for (const first of parts) {
      if (first.used) continue;
      const ring = [];
      for (let p = first; p && !p.used;) { p.used = true; ring.push(p.n); p = from.get(p.end)?.find((q) => !q.used); }
      result.push(ring);
    }
    return result;
  });
}

/** Where each area's number goes: its widest place, in a large winding area also others far from it. As x, y, room in units. */
function places(areas, count, width, height) {
  const d = depths(areas, width, height), order = Array.from({ length: count }, () => []);
  // Only the ridges, where no neighbour is further inside.
  for (let y = 0, i = 0; y < height; y++) for (let x = 0; x < width; x++, i++) {
    if ((x && d[i - 1] > d[i]) || (x < width - 1 && d[i + 1] > d[i]) || (y && d[i - width] > d[i]) || (y < height - 1 && d[i + width] > d[i])) continue;
    order[areas[i]].push(i);
  }
  return order.map((ridge) => {
    ridge.sort((i, j) => d[j] - d[i] || i - j);
    const found = [];
    for (const i of ridge) {
      if (found.length === 4 || d[i] < d[ridge[0]] * 0.5 || (found.length && d[i] < 24)) break;
      const x = i % width, y = (i - x) / width;
      if (found.every(([u, v]) => Math.hypot(u - x, v - y) > 230)) found.push([x, y, d[i] / 3]);
    }
    return found.flatMap(([x, y, r]) => [Math.round((x + 0.5) * UNITS), Math.round((y + 0.5) * UNITS), Math.max(1, Math.round(r * UNITS))]);
  });
}

/** One photo, to be turned into a drawing. `data` holds red, green, blue and one unused value per pixel. */
export class Treatment {
  constructor({ data, width, height }) {
    if (Math.max(width, height) > LONGEST || Math.min(width, height) < 100) throw new Error(`Unexpected size ${width} x ${height}`);
    Object.assign(this, { width, height, lab: toLab(data, width * height) });
  }

  /** Gives { drawing, flat, facts }: the drawing, its colour number per pixel, and what `suits` judges. */
  draw() {
    const { colours, different, uses, most, narrowest, similar, steps, soft } = DRAWN, { width, height } = this, count = width * height;
    // Points per pixel when the whole page is shown on an iPad held sideways, about 1000 x 666 points. Upright pictures are shown
    // smaller, so their smallest areas have to be larger; only by half, because the iPad can be turned.
    const shown = Math.min(1000 / width, 666 / height), radius = narrowest * Math.sqrt(Math.max(1, 1 / shown));
    const lab = smooth(this.lab, width, height, SIGMA), next = random(13);
    // Strong colours are picked more often: the small red bird matters more than its share of the picture.
    const points = [], weights = [];
    for (let i = 0; i < Math.max(9000, colours * 100); i++) { const p = next() * count | 0, c = [lab[0][p], lab[1][p], lab[2][p]]; points.push(c); weights.push(1 + Math.hypot(c[1], c[2]) / 18); }
    const first = palette(points, weights, Math.round(colours * 1.3), next);
    let map = new Int32Array(count);
    for (let i = 0; i < count; i++) map[i] = closest([lab[0][i], lab[1][i], lab[2][i]], first);
    map = rounded(map, width, height, 2, 2);
    const raw = connected(map, width, height);
    let result = joined(raw, lab, width, { most, radius, similar });
    // Rounding may cut an area at a narrow place, so what is too small afterwards is joined again.
    result = joined(connected(rounded(result.areas, width, height, 1, steps), width, height), lab, width, { most, radius, similar });

    const plain = palette(result.colours, result.sizes.map((s) => Math.sqrt(s)), colours, next), chosen = result.colours.map((c) => closest(c, plain));
    const shares = plain.map(() => 0);
    chosen.forEach((c, a) => { shares[c] += result.sizes[a]; });
    const final = friendly(plain, shares), into = final.map((_, i) => i);
    // Where two colours meet: how long, and how sharp the photo is there. A white sail before a pale sky has to stay apart from it.
    const k = final.length, long = new Float64Array(k * k), sharp = new Float64Array(k * k);
    const meet = (i, j, p, q) => {
      const a = chosen[result.areas[i]], b = chosen[result.areas[j]];
      if (a === b) return;
      const d = Math.sqrt(apart([this.lab[0][p], this.lab[1][p], this.lab[2][p]], [this.lab[0][q], this.lab[1][q], this.lab[2][q]]));
      for (const n of [a * k + b, b * k + a]) { long[n]++; sharp[n] += d; }
    };
    for (let y = 3; y < height - 4; y++) for (let x = 3; x < width - 4; x++) { const i = y * width + x; meet(i, i + 1, i - 2, i + 3); meet(i, i + width, i - 2 * width, i + 3 * width); }
    const between = (i, j) => { const n = i * k + j; return apart(final[i], final[j]) * (long[n] > 80 && sharp[n] / long[n] > 7.5 ? 4 : 1); };
    const merge = (from, to) => {
      into.forEach((c, i) => { if (c === from) into[i] = to; });
      shares[to] += shares[from];
      for (let c = 0; c < k; c++) if (c !== to) for (const m of [long, sharp]) { m[to * k + c] += m[from * k + c]; m[c * k + to] = m[to * k + c]; }
    };
    // Two shades nobody can tell apart become one, the more common of them.
    for (;;) {
      let pair = null, distance = different ** 2;
      for (let i = 0; i < final.length; i++) for (let j = 0; j < i; j++) {
        if (into[i] !== i || into[j] !== j) continue;
        const d = toHex(final[i]) === toHex(final[j]) ? 0 : between(i, j);
        if (d < distance) { distance = d; pair = shares[i] > shares[j] ? [j, i] : [i, j]; }
      }
      if (!pair) break;
      const [from, to] = pair;
      merge(from, to);
    }
    // A colour for only a few places becomes the nearest other one, unless it is really different: the one red boat stays red.
    for (;;) {
      const times = final.map(() => 0);
      for (const c of chosen) times[into[c]]++;
      let pair = null, lowest = Infinity;
      for (let i = 0; i < final.length; i++) {
        if (into[i] !== i || !times[i] || times[i] >= uses) continue;
        let best = -1, distance = (16 + 10 / times[i]) ** 2;
        for (let j = 0; j < final.length; j++) if (j !== i && into[j] === j && times[j]) { const d = between(i, j); if (d < distance) { distance = d; best = j; } }
        if (best >= 0 && distance < lowest) { lowest = distance; pair = [i, best]; }
      }
      if (!pair) break;
      const [from, to] = shares[pair[0]] > shares[pair[1]] ? [pair[1], pair[0]] : pair;
      merge(from, to);
    }
    const flat = new Int32Array(count);
    for (let i = 0; i < count; i++) flat[i] = into[chosen[result.areas[i]]];
    // Neighbours of the same colour are one area now.
    const { areas, count: total } = connected(flat, width, height);
    const used = [...new Set(flat)], sizes = final.map(() => 0);
    for (const c of flat) sizes[c]++;
    const order = sorted(used.map((c) => final[c])).map((i) => used[i]), number = new Map(order.map((c, i) => [c, i]));
    for (let i = 0; i < count; i++) flat[i] = number.get(flat[i]);
    const hues = order.map((c) => toHex(final[c]));

    const lines = outlines(areas, width, height, soft), around = rings(lines, total), labels = places(areas, total, width, height), colourOf = new Int32Array(total);
    for (let i = 0; i < count; i++) colourOf[areas[i]] = flat[i];
    const shades = order.map((c) => plain[c]), like = likeness(this.lab, flat, shades, width, height, 1, 0, 5), shapes = likeness(this.lab, flat, shades, width, height, 3, 3, 8);
    let error = 0, border = 0;
    for (let i = 0; i < count; i += 3) error += Math.sqrt(apart([this.lab[0][i], this.lab[1][i], this.lab[2][i]], plain[order[flat[i]]]));
    for (let i = 0; i < count - width; i++) { if (areas[i] !== areas[i + width]) border++; if (areas[i] !== areas[i + 1]) border++; }
    const mean = [0, 1, 2].map((j) => order.reduce((s, c) => s + plain[c][j] * sizes[c], 0) / count);
    // The share of areas less than 10 points wide then.
    const scale = 2 * shown / UNITS, tiny = labels.filter((l) => Math.max(...l.filter((_, i) => i % 3 === 2)) * scale < 10).length / total;
    return {
      drawing: {
        format: 1, level: levelOf(hues.length), width: width * UNITS, height: height * UNITS, palette: hues,
        // Each line as its first point and then the way to the next.
        lines: lines.map(({ line }) => line.flatMap(([x, y], i) => (i ? [x - line[i - 1][0], y - line[i - 1][1]] : [x, y]))),
        areas: around.map((r, a) => [colourOf[a], r, labels[a]]),
      },
      flat,
      facts: {
        areas: total, colours: order.length, error: error / (count / 3), border: border / Math.sqrt(count) / Math.sqrt(total),
        spread: Math.sqrt(order.reduce((s, c) => s + apart(plain[c], mean) * sizes[c], 0) / count), light: mean[0], tiny, like, shapes,
      },
    };
  }
}

/** The coloured drawing as a small picture, red, green, blue, 255 per pixel, half as large as the photo. */
export function miniature({ drawing, flat }, width, height) {
  const w = width >> 1, h = height >> 1, data = new Uint8ClampedArray(w * h * 4).fill(255);
  const colours = drawing.palette.map((c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)));
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = 2 * y * width + 2 * x, four = [flat[i], flat[i + 1], flat[i + width], flat[i + width + 1]], line = four.every((c) => c === four[0]) ? 1 : 0.62;
    for (let j = 0; j < 3; j++) data[(y * w + x) * 4 + j] = (colours[four[0]][j] + colours[four[1]][j] + colours[four[2]][j] + colours[four[3]][j]) / 4 * line;
  }
  return { data, width: w, height: h };
}

// Drawings made of lines: a page of a colouring book, scanned or as a file. Its lines stay as they are and lie on top; the paper
// between them becomes the areas. They have no colours of their own, so they are for free colouring only.

/** Lines need more pixels than colours. The caller also enlarges smaller pictures to this size. */
export const LONGEST_LINES = 2048;
const INK = { dark: 0.72, narrow: 3, most: 1500 };

/** How light each pixel is compared with the paper around it: 1 is paper, 0 black. So shadows and yellow paper do not matter. */
function onPaper(data, width, height) {
  const count = width * height, block = Math.ceil(Math.max(width, height) / 32), W = Math.ceil(width / block), H = Math.ceil(height / block), light = new Float32Array(count);
  for (let i = 0, p = 0; i < count; i++, p += 4) light[i] = 0.3 * data[p] + 0.59 * data[p + 1] + 0.11 * data[p + 2];
  // The light part of each block, and of the whole picture.
  const histograms = Array.from({ length: W * H }, () => new Uint32Array(256)), whole = new Uint32Array(256);
  for (let y = 0, i = 0; y < height; y++) for (let x = 0; x < width; x++, i++) { histograms[Math.floor(y / block) * W + Math.floor(x / block)][light[i] | 0]++; whole[light[i] | 0]++; }
  const bright = (h) => { let left = h.reduce((s, n) => s + n, 0) * 0.1, v = 255; while (v > 1 && (left -= h[v]) > 0) v--; return v; };
  const least = Math.max(20, bright(whole) * 0.6), own = histograms.map((h) => Math.max(least, bright(h)));
  // Large black parts are not paper: the lightest block near them counts.
  const paper = own.map((_, n) => { const x = n % W, y = (n - x) / W; let best = 0; for (let v = Math.max(0, y - 2); v <= Math.min(H - 1, y + 2); v++) for (let u = Math.max(0, x - 2); u <= Math.min(W - 1, x + 2); u++) best = Math.max(best, own[v * W + u]); return best; });
  for (let y = 0, i = 0; y < height; y++) {
    const v = Math.max(0, Math.min(H - 1, (y + 0.5) / block - 0.5)), v0 = Math.floor(v), v1 = Math.min(H - 1, v0 + 1), fv = v - v0;
    for (let x = 0; x < width; x++, i++) {
      const u = Math.max(0, Math.min(W - 1, (x + 0.5) / block - 0.5)), u0 = Math.floor(u), u1 = Math.min(W - 1, u0 + 1), fu = u - u0;
      light[i] /= (paper[v0 * W + u0] * (1 - fu) + paper[v0 * W + u1] * fu) * (1 - fv) + (paper[v1 * W + u0] * (1 - fu) + paper[v1 * W + u1] * fu) * fv;
    }
  }
  return light;
}

/** What tells a line drawing from a photo or painting: much empty paper, some dark lines, hardly any colour or even grey. */
export function lineFacts({ data, width, height }) {
  const light = onPaper(data, width, height), count = width * height, whitest = [0, 1, 2].map((j) => {
    const h = new Uint32Array(256);
    for (let i = j; i < data.length; i += 4) h[data[i]]++;
    let left = count * 0.1, v = 255;
    while (v > 1 && (left -= h[v]) > 0) v--;
    return v;
  });
  let paper = 0, dark = 0, colour = 0, grey = 0;
  for (let y = 0, i = 0; y < height; y++) for (let x = 0; x < width; x++, i++) {
    const l = light[i], c = [0, 1, 2].map((j) => data[i * 4 + j] / whitest[j]);
    if (l > 0.85) paper++; else if (l < 0.5) dark++;
    if (Math.max(...c) - Math.min(...c) > 0.2) colour++;
    if (l > 0.3 && l < 0.85 && x + 2 < width && y + 2 < height && Math.abs(l - light[i + 2]) < 0.06 && Math.abs(l - light[i + 2 * width]) < 0.06) grey++;
  }
  return { paper: paper / count, dark: dark / count, colour: colour / count, grey: grey / count };
}
export function isLineDrawing(picture) {
  const { paper, dark, colour, grey } = lineFacts(picture);
  return paper > 0.55 && dark > 0.005 && dark < 0.35 && colour < 0.02 && grey < 0.01;
}

/** Points near both ends of each long straight part: drawn as curves, its corners would otherwise be rounded far too much. */
function firm(line) {
  const near = 2 * UNITS;
  return line.flatMap(([x, y], i) => {
    if (!i) return [[x, y]];
    const [u, v] = line[i - 1], length = Math.hypot(x - u, y - v), part = near / length;
    return length < 3 * near ? [[x, y]] : [[Math.round(u + (x - u) * part), Math.round(v + (y - v) * part)], [Math.round(x + (u - x) * part), Math.round(y + (v - y) * part)], [x, y]];
  });
}

/** Turns a line drawing into areas and ink. Gives { drawing, facts, small }, the last as a picture a quarter as large. */
export function lineDrawing({ data, width, height }) {
  if (Math.max(width, height) > LONGEST_LINES || Math.min(width, height) < 100) throw new Error(`Unexpected size ${width} x ${height}`);
  const count = width * height, light = onPaper(data, width, height), ink = Int32Array.from(light, (l) => (l < INK.dark ? 1 : 0));
  // Dust.
  const spots = connected(ink, width, height), size = new Int32Array(spots.count);
  for (const a of spots.areas) size[a]++;
  for (let i = 0; i < count; i++) if (ink[i] && size[spots.areas[i]] < 10) ink[i] = 0;
  // Slightly thicker lines close the small gaps in them. What is left of the paper are the areas, without those too narrow to colour.
  const wall = Int32Array.from(ink);
  for (let y = 0, i = 0; y < height; y++) for (let x = 0; x < width; x++, i++) if (ink[i]) {
    if (x) wall[i - 1] = 1;
    if (x < width - 1) wall[i + 1] = 1;
    if (y) wall[i - width] = 1;
    if (y < height - 1) wall[i + width] = 1;
  }
  const parts = connected(wall, width, height), deep = depths(parts.areas, width, height), deepest = new Int32Array(parts.count), paper = new Uint8Array(parts.count);
  for (let i = 0; i < count; i++) { const a = parts.areas[i]; if (deep[i] > deepest[a]) deepest[a] = deep[i]; paper[a] = 1 - wall[i]; }
  const all = [...deepest.keys()].filter((a) => paper[a]).sort((a, b) => deepest[b] - deepest[a] || a - b);
  const kept = all.filter((a) => deepest[a] / 3 >= INK.narrow).slice(0, INK.most), name = new Int32Array(parts.count).fill(-1);
  if (!kept.length) throw new Error("No areas between the lines");
  kept.forEach((a, n) => { name[a] = n; });
  // They grow over the paper and then below the lines until they meet.
  const areas = new Int32Array(count).fill(-1), queue = new Int32Array(count);
  let end = 0;
  for (let i = 0; i < count; i++) if (name[parts.areas[i]] >= 0) { areas[i] = name[parts.areas[i]]; queue[end++] = i; }
  for (const over of [false, true]) {
    for (let at = 0; at < end; at++) {
      const i = queue[at], x = i % width;
      for (const j of [x ? i - 1 : -1, x < width - 1 ? i + 1 : -1, i - width, i + width]) {
        if (j < 0 || j >= count || areas[j] >= 0 || (!over && ink[j])) continue;
        areas[j] = areas[i];
        queue[end++] = j;
        // A strip or speck of paper on the other side of a line belongs to one area as a whole.
        if (over && !ink[j]) for (let k = end - 1; k < end; k++) {
          const p = queue[k], u = p % width;
          for (const q of [u ? p - 1 : -1, u < width - 1 ? p + 1 : -1, p - width, p + width]) if (q >= 0 && q < count && areas[q] < 0 && !ink[q]) { areas[q] = areas[i]; queue[end++] = q; }
        }
      }
    }
  }
  const steps = (line) => line.flatMap(([x, y], i) => (i ? [x - line[i - 1][0], y - line[i - 1][1]] : [x, y]));
  const lines = outlines(areas, width, height, 0.8).map((l) => ({ ...l, line: firm(l.line) })), around = rings(lines, kept.length), labels = places(areas, kept.length, width, height);
  const edges = outlines(ink, width, height, 0.8).map((l) => ({ ...l, line: firm(l.line) }));
  const drawn = rings(edges, 2)[1].map((ring) => ring.flatMap((n, i) => { const line = n < 0 ? [...edges[~n].line].reverse() : edges[n].line; return i ? line.slice(1) : line; }))
    .filter((ring) => ring.length > 3);
  const shown = 2 * Math.min(1000 / width, 666 / height) / UNITS, sizes = new Int32Array(kept.length);
  for (const a of areas) sizes[a]++;
  const w = width >> 2, h = height >> 2, small = new Uint8ClampedArray(w * h * 4).fill(255);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let sum = 0;
    for (let v = 0; v < 4; v++) for (let u = 0; u < 4; u++) sum += Math.max(0, Math.min(1, (light[(4 * y + v) * width + 4 * x + u] - 0.15) / 0.7));
    small.fill(sum / 16 * 255, (y * w + x) * 4, (y * w + x) * 4 + 3);
  }
  return {
    drawing: { format: 1, level: 0, width: width * UNITS, height: height * UNITS, palette: ["#ffffff"], lines: lines.map(({ line }) => steps(line)), areas: around.map((r, a) => [0, r, labels[a]]), ink: drawn.map(steps) },
    facts: { areas: kept.length, tiny: labels.filter((l) => l[2] * shown < 10).length / kept.length, largest: Math.max(...sizes) / count },
    small: { data: small, width: w, height: h },
  };
}

/** The mean around each point, `r` to each side. */
function means(f, w, h, r) {
  const sums = new Float64Array((w + 1) * (h + 1)), result = new Float32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0, row = 0; x < w; x++) { row += f[y * w + x]; sums[(y + 1) * (w + 1) + x + 1] = sums[y * (w + 1) + x + 1] + row; }
  for (let y = 0; y < h; y++) {
    const top = Math.max(0, y - r) * (w + 1), end = Math.min(h, y + r + 1) * (w + 1), high = (end - top) / (w + 1);
    for (let x = 0; x < w; x++) { const left = Math.max(0, x - r), right = Math.min(w, x + r + 1); result[y * w + x] = (sums[end + right] - sums[top + right] - sums[end + left] + sums[top + left]) / ((right - left) * high); }
  }
  return result;
}
/**
 * How well the drawing shows what the photo does, 0 to 1: whether light and dark and the colours change in the same way around each point
 * (as in SSIM), where the photo shows something. `like` with the texture, `shapes` for what is still there when seen from further away.
 */
function likeness(lab, flat, colours, width, height, blurOwn, blurDrawn, reach) {
  const w = width >> 1, h = height >> 1, n = w * h, own = new Float32Array(n), drawn = new Float32Array(n), both = new Float32Array(n);
  for (let j = 0; j < 3; j++) {
    const p = new Float32Array(n), q = new Float32Array(n);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      for (const i of [2 * y * width + 2 * x, 2 * y * width + 2 * x + 1, (2 * y + 1) * width + 2 * x, (2 * y + 1) * width + 2 * x + 1]) { p[y * w + x] += lab[j][i] / 4; q[y * w + x] += colours[flat[i]][j] / 4; }
    }
    const a = means(p, w, h, blurOwn), b = means(q, w, h, blurDrawn), product = (u, v) => means(u.map((value, i) => value * v[i]), w, h, reach);
    const ma = means(a, w, h, reach), mb = means(b, w, h, reach), aa = product(a, a), bb = product(b, b), ab = product(a, b);
    for (let i = 0; i < n; i++) { own[i] += aa[i] - ma[i] ** 2; drawn[i] += bb[i] - mb[i] ** 2; both[i] += ab[i] - ma[i] * mb[i]; }
  }
  let sum = 0, all = 0;
  for (let i = 0; i < n; i++) {
    const strength = Math.sqrt(Math.max(0, own[i])), weight = Math.min(strength, 15);
    if (strength < 2) continue;
    sum += (2 * both[i] + 12) / (own[i] + drawn[i] + 12) * weight; all += weight;
  }
  return all ? sum / all : 1;
}
