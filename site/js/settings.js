const KEY = "coloring-settings";
const defaults = { sounds: true, showTimer: false, table: "mist", level: 1, mode: "numbers" };
/** Name (a text to translate) and colour of what surrounds the page. */
export const TABLES = {
  mist: ["Mist", "#dfe3ea"], linen: ["Linen", "#e6dccb"], sage: ["Sage", "#c5d2c0"], slate: ["Slate", "#40454d"], navy: ["Navy", "#1c2b4f"], oak: ["Oak", "#87613d"],
};

/** Keeps only known settings with usable values, wherever they come from. */
export function cleaned(values) {
  const result = { ...defaults };
  for (const key of Object.keys(defaults)) if (typeof values?.[key] === typeof defaults[key]) result[key] = values[key];
  if (!Object.hasOwn(TABLES, result.table)) result.table = defaults.table;
  if (![1, 2, 3].includes(result.level)) result.level = defaults.level;
  if (!["numbers", "free"].includes(result.mode)) result.mode = defaults.mode;
  return result;
}

function read() {
  try { return cleaned(JSON.parse(localStorage.getItem(KEY))); } catch { return { ...defaults }; }
}

export const settings = read();
export function change(values) {
  Object.assign(settings, cleaned({ ...settings, ...values }));
  try { localStorage.setItem(KEY, JSON.stringify(settings)); } catch { /* Kept until the app is closed. */ }
}
