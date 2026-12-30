// Makes the drawing of an own picture beside the page: receives its pixels, answers with the packed drawing under its level and a small picture.
// With `lines` it is a line drawing, level 0.
import { pack } from "./drawing.js";
import { lineDrawing, miniature, Treatment } from "./treatment.js";

onmessage = async ({ data: picture }) => {
  try {
    if (picture.lines) {
      const { drawing, small } = lineDrawing(picture);
      postMessage({ drawings: { 0: (await pack(drawing)).buffer }, small });
      return;
    }
    const result = new Treatment(picture).draw(), small = miniature(result, picture.width, picture.height);
    postMessage({ drawings: { [result.drawing.level]: (await pack(result.drawing)).buffer }, small });
  } catch (error) { postMessage({ error: String(error) }); }
};
