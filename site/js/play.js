// One drawing on the screen, from the first colour to the congratulations.
import { celebrate, nextShow, SHOWS } from "./celebrate.js";
import { asJpeg, rendered, Shapes } from "./drawing.js";
import { forget, isOwn, title } from "./pictures.js";
import { calm, change, settings, TABLES } from "./settings.js";
import { Sheet } from "./sheet.js";
import { play, prepareSounds } from "./sounds.js";
import { store } from "./store.js";
import { clock, k, percent, t } from "./texts.js";
import { button, choices, el, icon, iconButton, inform, shareFile, toggle } from "./ui.js";

const root = document.getElementById("game"), app = document.getElementById("app");
const PALETTE_HEIGHT = 92, REPLAY = 4500;
const PRAISE = [k("Beautifully done!"), k("What a picture!"), k("Congratulations!"), k("A masterpiece!"), k("What lovely colours!"), k("You have an artist's hand!"),
  k("Patience pays off!"), k("Picture perfect!"), k("Bravo!"), k("You did it!"), k("Magnificent!"), k("Simply wonderful!")];
const detail = (game) => (game.free ? t("A picture in your very own colours.") : game.hints === 0 && game.total >= 100 ? t("%lld areas without a single hint. Impressive!", game.total)
  : game.total >= 300 ? t("All %lld areas! That takes real patience.", game.total) : t("You coloured all %lld areas.", game.total));
/** For free colouring, besides the drawing's own colours: seven shades each of ten hues, and greys. */
const COLOURS = ["#ffffff", "#d9d9de", "#a3a3ab", "#6b6b73", "#3a3a40", "#17171a",
  ...[0, 22, 40, 52, 95, 150, 185, 215, 265, 325].flatMap((hue) => [[92, 88], [90, 76], [88, 64], [84, 52], [80, 41], [72, 30], [62, 20]].map(([s, l]) => hex(hue, s, l)))];
function hex(h, s, l) {
  const a = s / 100 * Math.min(l, 100 - l) / 100, f = (n) => { const q = (n + h / 30) % 12; return Math.round(255 * (l / 100 - a * Math.max(-1, Math.min(q - 3, 9 - q, 1)))).toString(16).padStart(2, "0"); };
  return `#${f(0)}${f(8)}${f(4)}`;
}
const isLight = (colour) => { const [r, g, b] = [1, 3, 5].map((i) => parseInt(colour.slice(i, i + 2), 16)); return r * 0.3 + g * 0.59 + b * 0.11 > 150; };
export const figure = (value, label) => el("div", { class: "figure" }, el("b", {}, value), el("span", {}, label));

let warned = false;
async function stored(work) {
  try { return await work; } catch (error) {
    console.error(error);
    if (!warned) { warned = true; inform(t("Your progress could not be saved"), t("Check that this iPad has free storage.")); }
    return undefined;
  }
}

/** Lets the player colour in `game` until they leave it or are done. */
export async function openGame(game) {
  prepareSounds();
  warned = false;
  dress();
  root.hidden = false;
  app.hidden = true;
  const shapes = new Shapes(game.drawing), small = () => asJpeg(rendered(shapes, game.colours, 480, true), 0.75);
  await stored(store.save(game));
  await new Promise((resolve) => page(game, shapes, small, resolve));
  root.hidden = true;
  root.replaceChildren();
  app.hidden = false;
}
function dress() {
  const [, colour] = TABLES[settings.table];
  root.style.setProperty("--table", colour);
  root.classList.toggle("light", isLight(colour));
}

function page(game, shapes, small, resolve) {
  const abort = new AbortController(), on = (target, type, handler) => target.addEventListener(type, handler, { signal: abort.signal });
  let sheet, result, show = null, menu = null, reference = null, number = game.free ? null : game.nextColour(), colour = game.free ? COLOURS[9] : null, over = false;
  const time = el("span", { class: "time", id: "time", hidden: !settings.showTimer, "aria-label": t("Time spent") }, clock(game.seconds));
  const closeMenu = () => { menu?.remove(); menu = null; };
  // Saving again before the last one ended would only write the same twice.
  let saving = null, unsaved = false;
  const save = (thumb = null) => {
    if (over) return saving;
    if (saving && !thumb) { unsaved = true; return saving; }
    saving = stored(store.save(game, thumb)).then(() => { saving = null; if (unsaved && !over) { unsaved = false; return save(); } return undefined; });
    return saving;
  };
  const close = () => { clearInterval(ticking); abort.abort(); sheet.close(); resolve(); };
  const leave = async () => {
    if (over) return;
    bar.inert = palette.inert = true;
    // With the small picture that the first page shows.
    const thumb = await small();
    await saving;
    await save(thumb);
    forget(`game ${game.picture}`);
    close();
  };

  // The colours

  const palette = el("div", { class: "palette", role: "radiogroup", "aria-label": t("Colours") });
  const pots = new Map();
  const pot = (key, value, properties, ...content) => {
    const b = el("button", { type: "button", class: `pot ${isLight(value) ? "bright" : ""}`, role: "radio", ...properties }, ...content);
    b.style.setProperty("--colour", value);
    pots.set(key, b);
    return b;
  };
  const update = () => {
    for (const [key, b] of pots) b.setAttribute("aria-checked", String(key === (game.free ? colour : number)));
    if (!game.free) for (const [n, b] of pots) {
      const part = 1 - game.left[n] / game.sizes[n];
      b.style.setProperty("--part", `${part * 360}deg`);
      b.classList.toggle("complete", part === 1);
      b.setAttribute("aria-label", t("Colour %lld, %@ done", n + 1, percent(part)));
    }
    if (game.free) { undo.disabled = !game.steps.length; redo.disabled = !game.undone.length; finish.disabled = !game.filled; }
    progress.textContent = percent(game.progress);
    showPicture.setAttribute("aria-pressed", String(Boolean(reference)));
    surface.setAttribute("aria-label", `${title(game.picture)}, ${percent(game.progress)}`);
  };
  const pick = (key) => {
    if (game.free) colour = key; else { number = key; sheet?.redraw(); }
    update();
    // Not scrollIntoView, which would also move the page in Safari.
    const b = pots.get(key);
    if (b) palette.scrollTo({ left: b.offsetLeft - (palette.clientWidth - b.offsetWidth) / 2, behavior: calm() ? "auto" : "smooth" });
  };
  const undo = iconButton("undo", t("Undo"), () => changed(game.undo()), { id: "undo" }), redo = iconButton("redo", t("Redo"), () => changed(game.redo()), { id: "redo" });
  const changed = (area) => { if (area !== null) { sheet.filled(area); save(); update(); } };
  const finish = button(t("I'm done"), () => complete(), { class: "main", id: "finish" });
  if (game.free) {
    const own = [...new Set(game.drawing.palette)];
    palette.append(pot("none", "#ffffff", { onclick: () => pick("none"), "aria-label": t("Eraser"), id: "eraser" }, icon("eraser")));
    const wheel = el("input", { type: "color", value: "#ff6a3d", id: "any-colour", "aria-label": t("Choose any colour"), oninput: () => {
      const value = wheel.value.toLowerCase();
      pots.delete(wheel.chosen);
      if (!pots.has(value)) { wheel.chosen = value; pots.set(value, mixed); }
      mixed.style.setProperty("--colour", value);
      mixed.classList.toggle("bright", isLight(value));
      pick(value);
    } });
    const mixed = el("label", { class: "pot mix", role: "radio" }, icon("wheel"), wheel);
    mixed.style.setProperty("--colour", "#ff6a3d");
    const row = (colours) => colours.map((c) => pot(c, c, { onclick: () => pick(c), "aria-label": c, "data-colour": c }));
    palette.append(mixed, ...row(COLOURS), ...shapes.ink ? [] : [el("i", { class: "gap" }), ...row(own.filter((c) => !COLOURS.includes(c)))]);
  } else palette.append(...game.drawing.palette.map((c, n) => pot(n, c, { onclick: () => pick(n), "data-number": String(n) }, el("span", {}, String(n + 1)))));

  // The buttons above

  const openMenu = (...content) => {
    if (menu) return closeMenu();
    menu = el("div", { class: "menu" }, ...content);
    root.append(menu);
  };
  const showPicture = iconButton("photos", t("Show Finished Picture"), () => {
    if (reference) { reference.remove(); reference = null; } else {
      reference = referencePicture(rendered(shapes, game.drawing.areas.map(([c]) => game.drawing.palette[c]), 1000, false), () => { reference = null; update(); });
      root.append(reference);
    }
    update();
  }, { id: "show-picture" });
  const progress = el("span", { class: "time", id: "progress", role: "status", "aria-label": t("Done") });
  const surface = el("canvas", { class: "sheet-canvas", role: "img" });
  const bar = el("div", { class: "bar" }, el("div", {}, iconButton("back", t("Back to Drawings"), leave, { id: "back" }), progress, time), el("div", {},
    ...game.free ? [undo, redo, finish] : [iconButton("find", t("Find an Area"), () => { const area = game.hint(number); if (area !== null) { closeMenu(); sheet.show(area); save(); } }, { id: "hint" })],
    // A line drawing has no colours to show.
    shapes.ink ? null : showPicture,
    iconButton("sliders", t("Options"), () => openMenu(
      toggle(t("Sounds"), null, settings.sounds, (sounds) => { change({ sounds }); prepareSounds(); }, { id: "table-sounds" }),
      toggle(t("Animations"), null, settings.animations, (animations) => { change({ animations }); sheet.calm = calm(); }, { id: "table-animations" }),
      toggle(t("Show Timer"), null, settings.showTimer, (showTimer) => { change({ showTimer }); time.hidden = !showTimer; }, { id: "show-timer" }),
      tableChoice((value) => { dress(); sheet.setTable(value); })), { id: "options" }),
    iconButton("fit", t("Fit to Screen"), () => sheet.fit(), { id: "fit" })));
  /** Puts the upper controls beside the page instead of above when that makes it larger. */
  const freeArea = (width, height) => {
    const css = getComputedStyle(root), inset = parseFloat(css.paddingTop) || 0, bottom = height - PALETTE_HEIGHT - (parseFloat(css.paddingBottom) || 0) - 10, { width: w, height: h } = shapes;
    const above = { left: 12, right: width - 12, top: inset + 66, bottom }, beside = { left: 72, right: width - 72, top: inset + 10, bottom };
    const scale = (a) => Math.min((a.right - a.left) / w, (a.bottom - a.top) / h), sides = !game.free && scale(beside) > scale(above);
    root.classList.toggle("sides", sides);
    return sides ? beside : above;
  };
  root.replaceChildren(surface, bar, palette);

  sheet = new Sheet(surface, {
    game, shapes, table: TABLES[settings.table][1], freeArea, chosen: () => number,
    onTap(x, y, reach) {
      closeMenu();
      if (game.free) {
        const area = sheet.hit(x, y), value = colour === "none" ? null : colour;
        if (area === null || !game.paint(area, value)) return;
        sheet.filled(area, [x, y]);
      } else {
        const area = sheet.meant(x, y, reach, (i) => game.colours[i] === null && shapes.areas[i].colour === number);
        if (area === null) {
          // Another colour's area: point at that colour instead of doing nothing.
          const other = sheet.hit(x, y);
          if (other !== null && game.colours[other] === null) nudge(shapes.areas[other].colour);
          return;
        }
        game.fill(area, number);
        sheet.filled(area, [x, y]);
        if (game.isComplete) { update(); setTimeout(complete, 420); return; }
        if (!game.left[number]) { play("snap"); update(); pick(game.nextColour(number)); }
      }
      save();
      update();
    },
    onHold(x, y) {
      const area = sheet.hit(x, y);
      if (area === null) return;
      if (game.free) { if (game.colours[area]) pick(game.colours[area]); } else if (game.colours[area] === null) pick(shapes.areas[area].colour);
    },
  });
  sheet.calm = calm();
  const nudge = (n) => {
    const b = pots.get(n);
    palette.scrollTo({ left: b.offsetLeft - (palette.clientWidth - b.offsetWidth) / 2, behavior: calm() ? "auto" : "smooth" });
    b.classList.remove("nudge");
    void b.offsetWidth;
    b.classList.add("nudge");
  };

  async function complete() {
    if (over || sheet.closed) return;
    over = true;
    closeMenu();
    reference?.remove();
    bar.hidden = palette.hidden = true;
    // Kept at once: closing the app during the celebration loses nothing.
    result = (async () => { await saving; await stored(store.finish(game, await asJpeg(rendered(shapes, game.colours, 480, false), 0.78))); })();
    show = nextShow();
    sheet.room = { left: 14, right: sheet.width - 14, top: 14, bottom: sheet.height - 14 };
    const early = performance.now() + 800;
    let skip = () => {};
    on(surface, "pointerdown", () => { if (performance.now() > early) { sheet.skip(); skip(); } });
    await sheet.replay(calm() ? 0 : REPLAY);
    if (sheet.closed) return;
    play("finish");
    if (!calm()) {
      const canvas = el("canvas", { class: "show" });
      root.append(canvas);
      celebrate(canvas, show);
      // The finished picture and the show alone for a moment.
      if (!sheet.skipped) await new Promise((done) => { skip = done; setTimeout(done, 3500); });
    }
    await result;
    if (sheet.closed) return;
    const name = PRAISE[Math.floor(Math.random() * PRAISE.length)], done = button(t("Done"), close, { class: "main", id: "done" });
    const message = el("div", { class: "finish", role: "dialog", "aria-label": t(name), "data-show": show },
      el("div", { class: "symbol", "aria-hidden": "true" }, SHOWS[show]),
      el("div", { class: "praise" }, el("h2", {}, t(name)), el("p", { class: "detail" }, detail(game))),
      el("div", { class: "figures" }, figure(String(game.filled), t("Areas")), settings.showTimer ? figure(clock(game.seconds), t("Time")) : null, game.free ? null : figure(String(game.hints), t("Hints"))),
      el("div", { class: "row" }, el("button", { type: "button", id: "share", onclick: () => file && shareFile(file) }, t("Share")), done));
    // Prepared now, because the share window may only open directly after a tap.
    let file = null;
    asFile(shapes, game.colours, game.picture).then((f) => { file = f; }, console.error);
    root.append(message);
    sheet.makeRoom(message.offsetHeight + 28);
    done.focus({ preventScroll: true });
  }

  update();
  const ticking = setInterval(() => {
    if (document.hidden || over) return;
    game.seconds++;
    time.textContent = clock(game.seconds);
  }, 1000);
  on(document, "visibilitychange", async () => { if (document.hidden && !over) save(await small()); });
}

/** The finished picture as a file to share or save. */
export const asFile = async (shapes, colours, id) => new File([await asJpeg(rendered(shapes, colours, 2400, false), 0.92)], `${isOwn(id) ? "coloring" : title(id).normalize("NFD").replace(/[^A-Za-z0-9]+/g, "-").replace(/^-|-$/g, "").toLowerCase() || "coloring"}.jpg`, { type: "image/jpeg" });

export const tableChoice = (onchange) => choices(t("Background"), Object.entries(TABLES).map(([key, [name, colour]]) => {
  const swatch = el("i", {});
  swatch.style.background = colour;
  return [key, swatch, { "aria-label": t(name), title: t(name) }];
}), settings.table, (key) => { change({ table: key }); onchange?.(TABLES[key][1]); }, "swatches");

/** The finished picture in a small window that can be moved, and enlarged with a tap. */
function referencePicture(image, onclose) {
  image.setAttribute("role", "img");
  image.setAttribute("aria-label", t("Finished picture"));
  const panel = el("div", { class: "reference" }, image, iconButton("close", t("Hide Picture"), () => { panel.remove(); onclose(); }));
  let from = null, offset = { x: 0, y: 0 }, moved = false;
  image.addEventListener("pointerdown", (e) => { image.setPointerCapture?.(e.pointerId); from = { x: e.clientX - offset.x, y: e.clientY - offset.y }; moved = false; });
  image.addEventListener("pointermove", (e) => {
    if (!from) return;
    const next = { x: e.clientX - from.x, y: e.clientY - from.y };
    if (!moved && Math.hypot(next.x - offset.x, next.y - offset.y) < 6) return;
    moved = true;
    offset = next;
    panel.style.transform = `translate(${offset.x}px, ${offset.y}px)`;
  });
  image.addEventListener("pointercancel", () => { from = null; });
  image.addEventListener("pointerup", () => { if (from && !moved) panel.classList.toggle("large"); from = null; });
  return panel;
}
