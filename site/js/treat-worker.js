// Makes drawings of an own picture beside the page: receives its pixels, answers with the three packed drawings and a small picture.
import { pack } from "./drawing.js";
import { miniature, Treatment } from "./treatment.js";

onmessage = async ({ data: picture }) => {
  try {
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
