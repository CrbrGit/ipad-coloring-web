import { el, icon } from "./ui.js";
import { k, language, t } from "./texts.js";
import { offline, prepareOffline } from "./offline.js";
import { openGame } from "./play.js";
import { drawingsPage, finishedPage, photosPage, settingsPage } from "./pages.js";
import { setup } from "./setup.js";
import { store } from "./store.js";

const TABS = [["drawings", k("Drawings"), "brush", drawingsPage], ["photos", k("My Photos"), "photos", photosPage],
  ["finished", k("Finished"), "trophy", finishedPage], ["settings", k("Settings"), "gear", settingsPage]];
const app = document.getElementById("app");
let tab = "drawings", drawing = 0;

document.documentElement.lang = language;
document.title = t("Colouring");

let opening = false;
/** Plays the game that `prepare` gives, if any. A second tap meanwhile does nothing. */
async function start(prepare) {
  if (opening) return;
  opening = true;
  try {
    const game = await prepare();
    // The page is hidden during the game and would forget its place.
    const place = scrollY;
    if (game) { await openGame(game); await show(tab, place); }
  } finally { opening = false; }
}
const actions = {
  show: () => show(),
  /** Asks for the difficulty of a picture, then starts. */
  choose: (picture) => start(() => setup(picture)),
  resume: (picture) => start(() => store.game(picture)),
};

async function show(next = tab, place = scrollY) {
  const changed = next !== tab, turn = ++drawing;
  tab = next;
  const [, name, , page] = TABS.find(([id]) => id === tab);
  let content;
  try { content = await page(actions); } catch (error) {
    console.error(error);
    content = el("p", { class: "empty" }, t("Your data could not be read"));
  }
  // A slower, earlier request must not replace a newer page.
  if (turn !== drawing) return;
  const scroll = changed ? 0 : place;
  app.replaceChildren(
    el("nav", { class: "tabs" }, ...TABS.map(([id, label, symbol]) => el("button", {
      type: "button", id: `tab-${id}`, "aria-current": id === tab ? "page" : undefined, onclick: () => show(id),
    }, icon(symbol), el("span", {}, t(label))))),
    offline.update ? el("p", { class: "banner" }, t("A new version is ready."), " ", el("button", { type: "button", onclick: offline.update }, t("Restart"))) : "",
    el("main", {}, el("h1", {}, t(name)), content));
  scrollTo(0, scroll);
}

addEventListener("offline-changed", () => {
  const status = document.getElementById("offline-status");
  if (status) { status.textContent = offline.text; status.dataset.ready = String(offline.ready); }
  if (offline.update && !document.querySelector(".banner")) show();
});
// New pictures from the library. During a game the page is drawn again at its end anyway.
addEventListener("library-changed", () => { if (!opening && !document.querySelector("dialog[open]")) show(); });
addEventListener("unhandledrejection", (event) => { console.error(event.reason); });
// Safari's own page zoom would fight with the board's.
document.addEventListener("gesturestart", (e) => e.preventDefault(), { passive: false });

await show();
prepareOffline();
