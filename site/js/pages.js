// The four pages of the app. Each returns its content, freshly read from the store.
import { createBackup, readBackup } from "./backup.js";
import { chooseCrop } from "./crop.js";
import { dailyPicture } from "./daily.js";
import { KEEP_ALL, offline, runningVersion, savePictures } from "./offline.js";
import { replayOn } from "./sheet.js";
import { rendered, Shapes } from "./drawing.js";
import { catalog, decode, drawingOf, exists, forget, isOwn, ownPicture, ownThumbnail, photoTitle, smallFile, storedPictures, title, urlOf } from "./pictures.js";
import { asFile, figure, tableChoice } from "./play.js";
import { change, settings } from "./settings.js";
import { LEVEL_NAMES } from "./setup.js";
import { revived, store } from "./store.js";
import { clock, date, k, language, percent, t } from "./texts.js";
import { button, choices, confirmed, el, icon, iconButton, inform, sheet, shareFile, toggle } from "./ui.js";

const CATEGORIES = [["all", k("All"), "grid"], ["nature", k("Nature"), "nature"], ["animals", k("Animals"), "animals"], ["cities", k("Cities"), "cities"],
  ["art", k("Art"), "art"], ["space", k("Space"), "space"], ["food", k("Food"), "food"]];
/** All line drawings, whatever their folder. */
const LINES = "*lines";
let category = "all", unfinishedOnly = false;

/** The known categories and, after them, folders of the library with other names. */
function categories() {
  const names = new Set(CATEGORIES.map(([id]) => id)), used = new Set(catalog.map((p) => p.category));
  const more = [...used].filter((name) => name && !names.has(name)).sort((a, b) => a.localeCompare(b, language)).map((name) => [name, name, "folder"]);
  const lines = catalog.some((p) => p.level === 0) ? [[LINES, t("Line Drawings"), "pencil"]] : [];
  return [...CATEGORIES.map(([id, name, symbol]) => [id, t(name), symbol]), ...lines, ...more, ...used.has("") ? [["", t("Other"), "folder"]] : []];
}

const STEP = 60, shown = new Map();
/** A grid that creates its cards while the player scrolls. `name` remembers how many, so that returning to the page finds the same place. */
function growingGrid(name, items, create) {
  const end = el("div", { class: "end" }), grid = el("div", { class: "grid" });
  let count = 0;
  const grow = (to) => { grid.append(...items.slice(count, to).map(create)); count = Math.min(to, items.length); shown.set(name, count); end.hidden = count === items.length; };
  grow(Math.max(STEP, shown.get(name) ?? 0));
  const watch = new IntersectionObserver(([entry]) => {
    if (!entry.isIntersecting) return;
    grow(count + STEP);
    // Asks again, in case the end is still in reach.
    watch.unobserve(end);
    if (count < items.length) watch.observe(end);
  }, { rootMargin: "1200px" });
  if (count < items.length) watch.observe(end);
  return [grid, end];
}

const image = (src) => el("img", { src, alt: "", loading: "lazy", decoding: "async", draggable: false });

const views = new IntersectionObserver((entries) => { for (const { target, isIntersecting } of entries) if (isIntersecting) load(target); }, { rootMargin: "600px" });
/** Shows a small picture from the library. Those in view do not wait until all are stored. */
async function load(img) {
  const file = await smallFile(img.dataset.small);
  // Without a file it is tried again when it next comes into view.
  if (!file || img.src) return;
  views.unobserve(img);
  const url = URL.createObjectURL(file);
  img.onload = img.onerror = () => URL.revokeObjectURL(url);
  img.src = url;
}
function small(id, photos) {
  if (isOwn(id)) return image(ownThumbnail(id, photos));
  const img = el("img", { alt: "", decoding: "async", draggable: false, "data-small": id });
  views.observe(img);
  return img;
}

/** `src` is a picture of how far it is; without one the card shows, faintly, what it could become. */
function card(id, name, photos, { src, progress, done, away, extra, ...properties }) {
  return el("button", { type: "button", class: "card", ...properties },
    el("span", { class: `frame ${src || done ? "" : "pale"}` }, src ? image(src) : small(id, photos),
      progress !== undefined ? el("progress", { max: 1, value: progress, "aria-label": t("In progress, %@", percent(progress)) }) : null,
      done ? el("span", { class: "badge", role: "img", "aria-label": t("Finished") }, icon("check")) : null,
      away ? el("span", { class: "badge away", role: "img", "aria-label": t("Loads when opened") }, icon("cloud")) : null),
    el("span", { class: "name" }, name), extra);
}

const soFar = (game) => urlOf(`game ${game.picture}`, game.thumb);

export async function drawingsPage({ choose, resume }) {
  const [games, finished, photos] = await Promise.all([store.games(), store.finished(), store.photos()]);
  const progress = new Map(games.map((g) => [g.picture, g])), done = new Set(finished.map((f) => f.picture));
  const stored = await storedPictures().catch(() => new Set());
  const daily = dailyPicture([...done], navigator.onLine && catalog.length <= KEEP_ALL ? null : stored);
  savePictures();
  const chips = categories();
  if (!chips.some(([id]) => id === category)) category = "all";
  const list = el("div", { class: "page" });
  const fill = () => {
    const wanted = catalog.filter((p) => (category === "all" || (category === LINES ? p.level === 0 : p.category === category)) && !(unfinishedOnly && done.has(p.id)));
    list.replaceChildren(...wanted.length ? growingGrid(`${category}/${unfinishedOnly}`, wanted, (p) => card(p.id, title(p.id), photos, {
      src: progress.has(p.id) ? soFar(progress.get(p.id)) : "", progress: progress.get(p.id)?.progress, done: done.has(p.id), away: catalog.length > KEEP_ALL && !stored.has(p.id), onclick: () => choose(p.id), "data-picture": p.id,
      extra: el("small", {}, t(LEVEL_NAMES[p.level])),
    })) : [el("p", { class: "note" }, t("You have finished all of these."))]);
  };
  fill();
  // The large picture is drawn anew: the small one is not sharp enough for it.
  const large = daily && small(daily.id);
  if (daily) drawingOf(daily.id).then((drawing) => { if (drawing) large.replaceWith(rendered(new Shapes(drawing), drawing.areas.map(([c]) => drawing.palette[c]), 2200, false)); }).catch(console.error);
  const open = games.filter((g) => exists(g.picture, photos));
  return el("div", { class: "page" },
    !daily ? null : el("button", { type: "button", class: "daily", id: "daily", onclick: () => choose(daily.id) }, large,
      el("span", { class: "caption" }, el("small", {}, t("Drawing of the Day")), el("b", {}, title(daily.id)), el("small", {}, date(Date.now(), { weekday: "long", day: "numeric", month: "long" })))),
    open.length ? [el("h2", {}, t("Continue")), el("div", { class: "strip" }, ...open.map((g) => card(g.picture, title(g.picture), photos, {
      src: soFar(g), progress: g.progress, "data-continue": g.picture, onclick: () => resume(g.picture),
    })))] : null,
    !catalog.length ? el("div", { class: "empty", id: "no-pictures" }, el("p", {}, offline.missing ? t("The pictures could not be fetched. Connect to the internet and try again.") : t("Fetching the pictures…")),
      offline.missing ? button(t("Try Again"), () => location.reload(), { class: "main", id: "try-again" }) : null) : null,
    !catalog.length ? null : choices(t("Drawings"), chips.map(([id, name, symbol]) => [id, el("span", {}, icon(symbol), name), {}]), category, (id) => { category = id; fill(); }, "chips"),
    done.size ? toggle(t("Hide finished drawings"), null, unfinishedOnly, (on) => { unfinishedOnly = on; fill(); }, { id: "unfinished" }) : null,
    catalog.length ? list : null);
}

export async function photosPage({ choose, show }) {
  const [photos, games, finished] = await Promise.all([store.photos(), store.games(), store.finished()]);
  const progress = new Map(games.map((g) => [g.picture, g])), done = new Set(finished.map((f) => f.picture));
  const add = async (file) => {
    if (!file) return;
    const picture = await decode(file);
    if (!picture || Math.min(picture.naturalWidth, picture.naturalHeight) < 200) { await inform(t("This picture could not be opened")); return; }
    const part = await chooseCrop(picture);
    if (!part) return;
    const bar = el("progress", {}), wait = el("dialog", { class: "box", "aria-label": t("Drawing your picture…") }, el("h2", {}, t("Drawing your picture…")), bar);
    wait.addEventListener("cancel", (e) => e.preventDefault());
    document.body.append(wait);
    wait.showModal();
    let id = null;
    try {
      const photo = await ownPicture(picture, part);
      await store.addPhoto(photo);
      ({ id } = photo);
    } catch (error) { console.error(error); }
    wait.remove();
    if (!id) { await inform(t("This picture could not be opened"), t("Check that this iPad has free storage.")); return; }
    await show();
    choose(id);
  };
  const input = el("input", { type: "file", accept: "image/*", hidden: true, id: "photo-file", onchange: () => { const [file] = input.files; input.value = ""; add(file); } });
  const pick = button(t("Choose Photo"), () => input.click(), { class: "main", id: "choose-photo" });
  const remove = async (photo) => {
    const text = t("Its drawing in progress and finished drawings are removed too. The original photo is not touched.");
    if (!await confirmed(t("Delete this picture?"), text, t("Delete Picture"))) return;
    await store.removePhoto(photo.id);
    forget(photo.id);
    show();
  };
  const page = el("div", { class: "page" }, input, photos.length
    ? [el("div", {}, pick), el("div", { class: "grid" }, ...photos.map((photo) => el("div", { class: "own" },
      card(photo.id, photoTitle(photo), photos, { src: progress.has(photo.id) ? soFar(progress.get(photo.id)) : "", progress: progress.get(photo.id)?.progress, done: done.has(photo.id), onclick: () => choose(photo.id), "data-picture": photo.id }),
      iconButton("trash", t("Delete"), () => remove(photo)))))]
    : el("div", { class: "empty" }, icon("photos"), el("h2", {}, t("Turn your own pictures into drawings")),
      el("p", {}, t("Choose a photo or a file, or drop a picture here. It stays on this iPad. Pictures with one clear subject work best.")), pick,
      navigator.standalone === false ? el("p", { class: "note" }, t("Install the app first: your drawings are kept separately in Safari.")) : null));
  page.addEventListener("dragover", (e) => { e.preventDefault(); page.classList.add("target"); });
  page.addEventListener("dragleave", () => page.classList.remove("target"));
  page.addEventListener("drop", (e) => { e.preventDefault(); page.classList.remove("target"); add(e.dataTransfer.files[0]); });
  return page;
}

export function milestones(finished) {
  const areas = finished.reduce((sum, f) => sum + f.areas, 0);
  return [
    [k("First drawing"), finished.length >= 1], [k("10 drawings"), finished.length >= 10], [k("50 drawings"), finished.length >= 50],
    [k("1,000 areas coloured"), areas >= 1000], [k("10,000 areas coloured"), areas >= 10_000],
    [k("A hard drawing"), finished.some((f) => f.level === 3 && f.mode === "numbers")],
    [k("100 areas without a hint"), finished.some((f) => f.mode === "numbers" && f.areas >= 100 && f.hints === 0)],
    [k("A drawing in your own colours"), finished.some((f) => f.mode === "free")],
  ];
}

export async function finishedPage({ choose, show }) {
  const [finished, photos] = await Promise.all([store.finished(), store.photos()]);
  if (!finished.length) return el("div", { class: "empty" }, icon("trophy"), el("h2", {}, t("No finished drawings yet")), el("p", {}, t("Every drawing you complete is kept here.")));
  const minutes = Math.floor(finished.reduce((sum, f) => sum + f.seconds, 0) / 60);
  const details = async (item) => {
    let game, shapes;
    try { game = await revived(item); shapes = new Shapes(game.drawing); } catch (error) { console.error(error); }
    const row = (label, value) => el("div", { class: "line" }, el("span", {}, label), el("b", {}, value));
    const canvas = shapes && el("canvas", { role: "img", "aria-label": title(item.picture) });
    if (canvas) { const scale = 1400 / Math.max(shapes.width, shapes.height); canvas.width = shapes.width * scale; canvas.height = shapes.height * scale; }
    const watch = (time) => replayOn(canvas, shapes, game.history(), time);
    let file = null;
    if (shapes) asFile(shapes, game.colours, item.picture).then((f) => { file = f; }, console.error);
    const answer = await sheet(title(item.picture), (close) => {
      if (canvas) requestAnimationFrame(() => watch(0));
      return [
        canvas ? el("div", { class: "large-picture" }, canvas) : null,
        el("div", { class: "list" }, row(t("Finished"), date(item.finishedAt, { dateStyle: "long", timeStyle: "short" })), row(t("Difficulty"), t(LEVEL_NAMES[item.level])),
          row(t("How to colour"), item.mode === "free" ? t("Free choice of colours") : t("By numbers")), row(t("Areas"), String(item.areas)), row(t("Time"), clock(item.seconds))),
        el("footer", { class: "row" }, canvas ? [button(t("Watch Again"), () => watch(6000), { id: "watch" }), button(t("Share"), () => file && shareFile(file), { id: "share" })] : null,
          exists(item.picture, photos) ? button(t("Colour Again"), () => close("again"), { class: "main", id: "again" }) : null),
      ];
    }, { actions: (close) => [iconButton("trash", t("Delete"), async () => { if (await confirmed(t("Remove this drawing?"), "", t("Remove"))) close("remove"); }, { class: "plain" })] });
    if (answer === "again") choose(item.picture);
    if (answer === "remove") { await store.removeFinished(item.id); forget(`done ${item.id}`); show(); }
  };
  return el("div", { class: "page" },
    el("section", { class: "panel" },
      el("div", { class: "figures" }, figure(finished.length.toLocaleString(language), t("Drawings finished")), figure(finished.reduce((sum, f) => sum + f.areas, 0).toLocaleString(language), t("Areas coloured")),
        figure(minutes >= 60 ? `${Math.floor(minutes / 60)} h ${minutes % 60} min` : `${minutes} min`, t("Time spent"))),
      el("h3", {}, t("Milestones")),
      el("ul", { class: "milestones" }, ...milestones(finished).map(([name, reached]) => el("li", { class: reached ? "reached" : "", "aria-label": `${t(name)}: ${reached ? t("Reached") : t("Not reached yet")}` }, icon("star"), t(name))))),
    ...growingGrid("finished", finished, (item) => card(item.picture, title(item.picture), photos, {
      src: urlOf(`done ${item.id}`, item.thumb), "data-finished": item.picture, onclick: () => details(item),
      extra: el("small", {}, `${t(LEVEL_NAMES[item.level])} · ${t("%lld areas", item.areas)} · ${date(item.finishedAt, { day: "numeric", month: "short" })}`),
    })));
}

export async function settingsPage({ show }) {
  const saveBackup = async (e) => {
    const opener = e.currentTarget;
    opener.disabled = true;
    opener.textContent = t("Preparing…");
    try {
      const file = await createBackup();
      // A second tap, because the share window may only open directly after one.
      await sheet(t("Backup"), (close) => [el("p", {}, t("The backup is ready.")),
        el("footer", { class: "row" }, button(t("Save Backup"), async () => { await shareFile(file); close(); }, { class: "main", id: "save-backup" }))], { className: "small" });
    } catch (error) { console.error(error); await inform(t("Your data could not be read")); }
    show();
  };
  const input = el("input", { type: "file", accept: ".json,application/json", hidden: true, id: "backup-file", onchange: async () => {
    const [file] = input.files;
    input.value = "";
    if (!file) return;
    let backup;
    try { backup = await readBackup(file); } catch { await inform(t("This file is not a usable backup")); return; }
    const content = t("%lld in progress, %lld finished, %lld own pictures", backup.games.length, backup.finished.length, backup.photos.length);
    if (!await confirmed(t("Add this backup to what is on this device?"), content, t("Restore"), false)) return;
    try {
      await store.merge(backup);
      for (const photo of backup.photos) forget(photo.id);
      for (const game of backup.games) forget(`game ${game.picture}`);
      change(backup.settings);
      await inform(t("The backup was restored."));
    } catch (error) { console.error(error); await inform(t("Your progress could not be saved"), t("Check that this iPad has free storage.")); }
    show();
  } });
  const version = await runningVersion();
  return el("div", { class: "page narrow" },
    el("h3", {}, t("Colouring")),
    el("div", { class: "list" }, toggle(t("Sounds"), null, settings.sounds, (sounds) => change({ sounds }), { id: "sounds" }), toggle(t("Animations"), null, settings.animations, (animations) => change({ animations }), { id: "animations" }), toggle(t("Show Timer"), null, settings.showTimer, (showTimer) => change({ showTimer })),
      el("div", { class: "line" }, el("span", {}, t("Background")), tableChoice())),
    el("h3", {}, t("Offline")),
    el("div", { class: "list" }, el("p", { id: "offline-status", role: "status", "data-ready": String(offline.ready) }, offline.text),
      navigator.standalone === false ? el("p", {}, t("To install: Share button, then “Add to Home Screen”.")) : null),
    el("h3", {}, t("Backup")),
    el("div", { class: "list" }, el("p", {}, t("A backup holds your drawings, finished or not, and your own pictures.")),
      el("div", { class: "row" }, button(t("Create Backup"), saveBackup, { id: "create-backup" }), button(t("Restore Backup"), () => input.click(), { id: "restore-backup" })), input),
    el("h3", {}, t("Picture Credits")),
    el("div", { class: "list", id: "credits" }, el("p", {}, t("Author, source and licence of a picture are shown before you start colouring it, under “About this picture”.")),
      el("p", {}, t("NASA pictures are used under NASA's media guidelines. NASA does not endorse this app."))),
    el("p", { class: "note" }, t("No ads, no purchases, no tracking. The app only connects to its own server, to load and update itself, and to GitHub, for the pictures; your pictures and drawings stay on this device.")),
    version ? el("p", { class: "note" }, t("Version %@", version)) : null);
}
