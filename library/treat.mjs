// Makes the drawings of one photo. prepare.py starts it: treat.mjs WIDTH HEIGHT FOLDER, with the pixels (red, green, blue) as input.
// Writes 1.bin, 2.bin, 3.bin and small.rgb into FOLDER and prints what it found as JSON.
import { readFileSync, writeFileSync } from "node:fs";
import { deflateSync } from "node:zlib";
import { miniature, Treatment } from "./treatment.js";

const [width, height] = process.argv.slice(2, 4).map(Number), folder = process.argv[4], rgb = readFileSync(0);
if (rgb.length !== width * height * 3) throw new Error("Unexpected amount of pixels");
const data = new Uint8Array(width * height * 4);
for (let i = 0, p = 0; p < rgb.length; i += 4) { data[i] = rgb[p++]; data[i + 1] = rgb[p++]; data[i + 2] = rgb[p++]; }
const treatment = new Treatment({ data, width, height }), facts = { judged: treatment.draw(0).facts };
let small;
for (const level of [3, 2, 1]) {
  const result = treatment.draw(level);
  writeFileSync(`${folder}/${level}.bin`, deflateSync(JSON.stringify(result.drawing), { level: 9 }));
  facts[level] = result.facts;
  if (level === 3) {
    small = miniature(result, width, height);
    const out = Buffer.alloc(small.width * small.height * 3);
    for (let i = 0, p = 0; p < out.length; i += 4) { out[p++] = small.data[i]; out[p++] = small.data[i + 1]; out[p++] = small.data[i + 2]; }
    writeFileSync(`${folder}/small.rgb`, out);
  }
}
console.log(JSON.stringify({ facts, small: [small.width, small.height] }));
