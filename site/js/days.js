// Which picture is offered on which day. The same rules as in the jigsaw.
export class SeededRandom {
  constructor(seed) {
    this.a = seed >>> 0; this.b = 0x9E3779B9; this.c = 0x243F6A88; this.counter = 1;
    for (let i = 0; i < 12; i++) this.next();
  }
  next() {
    const t = (this.a + this.b + this.counter) >>> 0;
    this.counter = (this.counter + 1) >>> 0;
    this.a = (this.b ^ (this.b >>> 9)) >>> 0;
    this.b = (this.c + (this.c << 3)) >>> 0;
    this.c = (((this.c << 21) | (this.c >>> 11)) + t) >>> 0;
    return t;
  }
  unit() { return this.next() / 4294967296; }
  jitter(amount) { return (this.unit() * 2 - 1) * amount; }
  below(bound) { return this.next() % bound; }
  shuffled(items) {
    const result = [...items];
    for (let i = result.length - 1; i > 0; i--) {
      const j = this.below(i + 1);
      [result[i], result[j]] = [result[j], result[i]];
    }
    return result;
  }
}

export const Daily = {
  /** Days since 1 January 2001. */
  dayNumber(year, month, day) {
    const y = month <= 2 ? year - 1 : year, m = month <= 2 ? month + 9 : month - 3, whole = Math.floor;
    return 365 * y + whole(y / 4) - whole(y / 100) + whole(y / 400) + whole((153 * m + 2) / 5) + day - 1 - 730791;
  },
  seed: (day) => (Math.max(0, day) ^ 0xDA110000) >>> 0,
};

/**
 * The picture of the day, chosen and remembered on the device, so that new pictures change nothing already decided.
 * Gives the choice for `day`: `last` itself while it still holds, otherwise a new one. New pictures come first, then
 * those never shown, then those never shown but finished, then the one shown longest ago.
 */
export function nextDaily(last, { day, pictures, finished, seed }) {
  if (last && last.day === day && pictures.includes(last.picture)) return last;
  const known = last?.known ?? [...pictures], shown = last?.shown ?? {};
  const waiting = pictures.filter((id) => !(id in shown));
  const group = [waiting.filter((id) => !known.includes(id)), waiting.filter((id) => !finished.includes(id)), waiting].find((g) => g.length);
  const picture = group ? group[new SeededRandom(seed).below(group.length)] : pictures.reduce((a, b) => (shown[b] < shown[a] ? b : a));
  return { day, picture, shown: { ...shown, [picture]: day }, known };
}

/**
 * The pictures of the coming days, so that they can be on the device before they are needed. Same order of preference as
 * `nextDaily`. What is already in `last.queue` stays there, except that new pictures go first and finished ones give way.
 */
export function dailyQueue(last, { pictures, finished, seed, length }) {
  const random = new SeededRandom(seed), all = new Set(pictures), known = new Set(last.known), done = new Set(finished);
  const isNew = (id) => !known.has(id) && !(id in last.shown);
  const queue = (last.queue ?? []).filter((id) => all.has(id) && id !== last.picture), queued = new Set(queue);
  const others = pictures.filter((id) => !queued.has(id) && id !== last.picture), waiting = others.filter((id) => !(id in last.shown));
  const unplayed = waiting.filter((id) => !done.has(id) && !isNew(id));
  let spare = unplayed.length;
  const kept = queue.filter((id) => !done.has(id) || spare-- <= 0);
  const oldest = others.filter((id) => id in last.shown).sort((a, b) => last.shown[a] - last.shown[b]);
  return [...kept.filter(isNew), ...random.shuffled(waiting.filter(isNew)), ...kept.filter((id) => !isNew(id)),
    ...random.shuffled(unplayed), ...random.shuffled(waiting.filter((id) => done.has(id) && !isNew(id))), ...oldest].slice(0, length);
}
