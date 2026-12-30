// Makes the drawings of one photo. prepare.py starts it: treat.mjs WIDTH HEIGHT FOLDER, with the pixels (red, green, blue) as input.
// Writes 1.bin, 2.bin, 3.bin and small.rgb into FOLDER and prints what it found as JSON. For a line drawing it only says so: it has to be started
// again with larger pixels and "lines" at the end, and then writes 0.bin instead.
import { readFileSync, writeFileSync } from "node:fs";
import { deflateSync } from "node:zlib";
import { isLineDrawing, lineDrawing, miniature, Treatment } from "./treatment.js";

const [width, height] = process.argv.slice(2, 4).map(Number), folder = process.argv[4], rgb = readFileSync(0);
if (rgb.length !== width * height * 3) throw new Error("Unexpected amount of pixels");
const data = new Uint8Array(width * height * 4);
for (let i = 0, p = 0; p < rgb.length; i += 4) { data[i] = rgb[p++]; data[i + 1] = rgb[p++]; data[i + 2] = rgb[p++]; }
const save = (drawing) => writeFileSync(`${folder}/${drawing.level}.bin`, deflateSync(JSON.stringify(drawing), { level: 9 }));
const saveSmall = ({ data: pixels, width: w, height: h }) => {
  const out = Buffer.alloc(w * h * 3);
  for (let i = 0, p = 0; p < out.length; i += 4) { out[p++] = pixels[i]; out[p++] = pixels[i + 1]; out[p++] = pixels[i + 2]; }
  writeFileSync(`${folder}/small.rgb`, out);
};
if (process.argv[5] === "lines") {
  const { drawing, facts: found, small: page } = lineDrawing({ data, width, height });
  save(drawing);
  saveSmall(page);
  console.log(JSON.stringify({ facts: { 0: found }, small: [page.width, page.height] }));
  process.exit();
}
if (isLineDrawing({ data, width, height })) { console.log(JSON.stringify({ lines: true })); process.exit(); }
const treatment = new Treatment({ data, width, height }), facts = { judged: treatment.draw(0).facts };
let small;
for (const level of [3, 2, 1]) {
  const result = treatment.draw(level);
  save(result.drawing);
  facts[level] = result.facts;
  if (level === 3) {
    small = miniature(result, width, height);
    saveSmall(small);
  }
}
console.log(JSON.stringify({ facts, small: [small.width, small.height] }));
