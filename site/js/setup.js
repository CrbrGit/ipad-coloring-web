import { rendered, Shapes } from "./drawing.js";
import { Game } from "./game.js";
import { drawingsOf, known, remember, title } from "./pictures.js";
import { change, settings } from "./settings.js";
import { store } from "./store.js";
import { k, percent, t } from "./texts.js";
import { button, choices, confirmed, el, inform, sheet } from "./ui.js";

// For the automated tests: starts with all but three areas filled.
const nearlyDone = new URLSearchParams(location.search).has("nearly-done");
export const LEVEL_NAMES = { 0: k("Line drawing"), 1: k("Easy"), 2: k("Medium"), 3: k("Hard") };

/** Who made the picture and where it comes from. */
function about(picture) {
  const { author, license, source } = picture ?? {};
  if (!author && !license && !source) return null;
  return el("details", { class: "about", id: "about" }, el("summary", {}, t("About this picture")),
    author || license ? el("p", {}, [author, license].filter(Boolean).join(" · ")) : null, source ? el("p", { class: "source" }, source) : null);
}

/** Lets the player choose the difficulty. Gives a game to play, or undefined. */
export async function setup(id) {
  // Shows a sign, by the style sheet and after a moment, while a picture is fetched.
  document.body.classList.add("waiting");
  let drawings;
  try { drawings = await drawingsOf(id); } finally { document.body.classList.remove("waiting"); }
  if (!drawings) { await inform(t("This picture is not saved on this device yet. Connect to the internet and try again.")); return undefined; }
  // A line drawing: nothing to choose, always free.
  const lines = drawings[0], chosen = () => lines ?? drawings[settings.level], mode = () => (lines ? "free" : settings.mode);
  const saved = await store.game(id), canvas = el("canvas", { class: "preview", id: "preview" }), amount = el("p", { class: "note", id: "amount" });
  const draw = () => {
    const drawing = chosen(), shapes = new Shapes(drawing), aspect = drawing.width / drawing.height;
    const w = Math.min(560, (lines ? 470 : 300) * aspect), size = 2 * Math.max(w, w / aspect);
    const colours = drawing.areas.map(([c]) => drawing.palette[c]), coloured = rendered(shapes, colours, size, true), blank = rendered(shapes, [], size, true);
    canvas.width = coloured.width;
    canvas.height = coloured.height;
    canvas.style.width = `${w}px`;
    canvas.style.aspectRatio = `${w} / ${w / aspect}`;
    // One half as it begins, the other as it ends.
    const ctx = canvas.getContext("2d"), half = canvas.width / 2, lean = canvas.height * 0.08;
    ctx.drawImage(blank, 0, 0);
    ctx.save();
    ctx.beginPath(); ctx.moveTo(half + lean, 0); ctx.lineTo(canvas.width, 0); ctx.lineTo(canvas.width, canvas.height); ctx.lineTo(half - lean, canvas.height); ctx.clip();
    ctx.drawImage(coloured, 0, 0);
    ctx.restore();
    for (const c of [coloured, blank]) c.width = c.height = 0;
    amount.textContent = mode() === "free" ? t("%lld areas, in any colours you like", drawing.areas.length) : t("%lld areas in %@ colours", drawing.areas.length, String(drawing.palette.length));
  };
  const create = () => {
    const game = Game.create({ picture: id, drawing: chosen(), mode: mode() });
    if (nearlyDone) game.drawing.areas.slice(3).forEach(([colour], i) => (game.free ? game.paint(i + 3, game.drawing.palette[colour]) : game.fill(i + 3, colour)));
    return game;
  };
  draw();
  remember(id);
  return sheet(title(id), (close) => [
    canvas, amount,
    lines ? null : choices(t("Difficulty"), [1, 2, 3].map((level) => [level, t(LEVEL_NAMES[level]), { id: `level-${level}` }]), settings.level, (level) => { change({ level }); draw(); }),
    lines ? null : choices(t("How to colour"), [["numbers", t("By numbers"), { id: "mode-numbers" }], ["free", t("Free choice of colours"), { id: "mode-free" }]], settings.mode, (mode) => { change({ mode }); draw(); }),
    el("footer", { class: "row" }, saved
      ? [button(t("Continue (%@)", percent(saved.progress)), () => close(saved), { class: "main", id: "continue" }),
        button(t("Start Over"), async () => {
          if (await confirmed(t("Start over?"), t("What you have coloured in this picture so far will be lost."), t("Start Over"))) close(create());
        }, { id: "new" })]
      : button(t("Start"), () => close(create()), { class: "main", id: "start" })),
    about(known.get(id)),
  ]);
}
