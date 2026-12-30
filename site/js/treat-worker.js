// Makes drawings of an own picture beside the page: receives its pixels, answers with the packed drawings by level and a small picture.
// With `lines` it is a line drawing, which gives only one, level 0.
import { pack } from "./drawing.js";
import { lineDrawing, miniature, Treatment } from "./treatment.js";

onmessage = async ({ data: picture }) => {
  try {
    if (picture.lines) {
      const { drawing, small } = lineDrawing(picture);
      postMessage({ drawings: { 0: (await pack(drawing)).buffer }, small });
      return;
    }
    const treatment = new Treatment(picture), drawings = {};
    let small;
    for (const level of [3, 2, 1]) {
      const result = treatment.draw(level);
      drawings[level] = (await pack(result.drawing)).buffer;
      if (level === 3) small = miniature(result, picture.width, picture.height);
      postMessage({ progress: (4 - level) / 3 });
    }
    postMessage({ drawings, small });
  } catch (error) { postMessage({ error: String(error) }); }
};
