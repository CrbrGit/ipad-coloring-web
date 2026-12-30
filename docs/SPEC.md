# Drawings and rules

What every version of the app has in common. Numbers are those of `site/js/treatment.js` and `game.js`, which decide in case of doubt.

## From photo to drawing

Input: at most 1024 pixels on the longest side, sRGB. The same pixels always give the same drawing.

1. Convert to Lab, where distances match what the eye sees. Lightness counts 0.7, colour 1.25.
2. Even out texture but keep edges (edge-avoiding filter with steps 1, 2, 4, 8).
3. Find the main colours (k-means from fixed random numbers; strong colours are picked more often) and give each pixel the nearest one.
4. Join connected areas with their most similar neighbour: first all that are too small or too narrow, then the least important until at most 1,200 are left. What stands out from its neighbours may be smaller (about 5 pixels wide) than a faint shade (9). Round the outlines, and join again what became too small.
5. Choose the final palette of at most 60 colours, stretch lightness a little and strengthen colours by 18 %. Then merge colours less than 8.5 apart, unless they meet at a sharp edge in the photo: a white sail stays apart from a pale sky. A colour for fewer than 4 places becomes the nearest other one, unless it is really different. Neighbouring areas of the same colour become one.
6. Sort so that similar colours are neighbours, from the lightest. Trace the outlines as lines shared by two areas, smooth them, and find the widest place of each area for its number. Large winding areas get up to four.

There is one drawing per picture. The player does not choose a difficulty; the app announces it, by the number of colours:

| Level | | Colours |
|---|---|---|
| 1 | Easy | up to 24 |
| 2 | Medium | 25 to 45 |
| 3 | Hard | 46 and more |

Upright and square pictures are shown smaller on an iPad held sideways; there the narrowest area is larger, by the square root of how much.

The server leaves out pictures that make a poor drawing (`suits` in `library/prepare.py`). Most important is whether things can still be recognised: `likeness` compares the drawing with the photo around each point, as SSIM does, in all three colour channels. Once with the texture (at least 0.72) and once after blurring both, which leaves the shapes (at least 0.85). Also left out: fewer than 60 areas or 8 colours, almost one colour, or more than 60 % of the areas less than 10 points wide on an iPad. Own photos are never refused.

## Drawing file

JSON, compressed with zlib (RFC 1950). 10 to 70 KB.

    {"format": 1, "level": 2, "width": 4096, "height": 2732,
     "palette": ["#f9f9fa", …],
     "lines": [[x, y, dx, dy, dx, dy, …], …],
     "areas": [[colour, [[line, line, …], …], [x, y, room, …]], …]}

- Units are quarters of a treatment pixel; y goes down.
- A line starts at x, y; the rest are steps from point to point.
- An area has the number of its colour, its closed rings, and the places of its number with the distance to the border. Line `n` is used forwards; `-n - 1` is line `n` backwards. Rings include holes: fill with the nonzero or the even-odd rule.
- Drawn as curves: from the first point, quadratic curves with each inner point as control point, ending in the middle between it and the next one, the last curve ending in the last point. Backwards this gives the same curve, so neighbours fit without gaps.
- The number shown is `colour + 1`.

Readers check everything before use: ranges, indices, colours as `#rrggbb` (`checkedDrawing`).

## Line drawings

A page of a colouring book: black lines on paper, without colours. It is recognised by its pixels: more than 55 % paper, 0.5 to 35 % dark, hardly any colour (2 %) or even grey (1 %), each compared with the paper around it, so that shadows and yellow paper do not matter.

Input: exactly 2048 pixels on the longest side; smaller pictures are enlarged. Darker than 72 % of the paper is ink. Lines are thickened by a pixel to close small gaps; what is left of the paper becomes the areas, without those narrower than about 8 pixels. The areas then grow below the lines until they meet, and take in the strips and specks left over.

The file is a drawing like the others, with these differences: `level` is 0, `palette` is `["#ffffff"]`, and `ink` holds closed lines, in the same notation as `lines`, filled black with the even-odd rule on top of everything, in place of outlines. The ink also stays when the drawing is done.

Its file is `drawings/<id>-0.bin`. It can only be coloured freely, and is never the drawing of the day.

The server leaves out those with fewer than 12 areas, with one area covering more than 93 %, or with more than 65 % of the areas less than 10 points wide.

## Library

`library/catalog.json`: `{"format": 1, "pictures": […]}`, newest first. Each picture has `id` (`p-` and 16 hexadecimal digits), `version` (10 digits), `category`, `title` by language, `width`, `height`, `level` (0 to 3), `areas` (how many), and optionally `author`, `source`, `license`. Files: `drawings/<id>-<level>.bin?v=<version>` and `thumbs/<id>.jpg?v=<version>` (512 pixels). Categories are `nature`, `animals`, `cities`, `art`, `space`, `food`, "" for others, or any own name.

The app asks for the list at launch and at most once an hour; without an answer it goes on with the last one. Pictures no longer listed are not offered, but stay usable for drawings in progress and results, which carry their own copy.

## Colouring

A game: `picture`, `mode`, `drawing`, `steps`, `hints`, `seconds`. One game per picture; starting over replaces it after a question. Saved after every step.

**By numbers** (`numbers`). `steps` are area indices in the order filled.
- One colour is always chosen; its unfilled areas are marked with a pattern.
- A tap fills the area hit if it has the chosen colour, otherwise the nearest one of that colour within 16 points. The colour spreads from the finger.
- A tap on an area of another colour fills nothing; that colour's pot moves to point itself out.
- Holding a finger on an area chooses its colour.
- When a colour is done, its pot is ticked and leaves the row, a sound plays, and the next unfinished colour is chosen.
- Hint: circles the smallest unfilled area of the chosen colour, moving and zooming only if needed. Counted.
- Done when every area is filled.

**Free** (`free`). `steps` are `[area, "#rrggbb" or null]`.
- Any colour on any area: 76 standard ones, the drawing's own, or any from the system's picker. Eraser, undo and redo without limit. A new step ends what could be redone.
- Holding a finger on a coloured area picks up its colour.
- Done when the player says so.

**The page.** Starts as large as possible, with the buttons above or beside it, whichever leaves more room. One finger moves, two zoom, up to 14 times. It never leaves the screen: whole when small, otherwise always under the middle. Numbers under 7 points high are not shown until zoomed.

**The end.** The result is saved first. Buttons disappear; the drawing is coloured in once more in 4.5 seconds, in the player's order; outlines vanish. Then one of four shows (confetti, balloons, fireworks, stars), never the same twice in a row, for 3.5 seconds alone and then behind a message, with the whole picture visible above it. A tap after 0.8 seconds skips. With reduced motion there is neither replay nor show.

**Drawing of the day.** Same rules as the jigsaw's: chosen once per day and remembered on the device, new pictures first, finished ones last. Adding pictures never changes it. The next 50 are chosen in advance, so that they can be stored.

## Backup

JSON: `{"format": "coloring-backup", "version": 1, "settings": {…}, "games": […], "finished": […], "photos": […]}`. Drawings and small pictures are base64. Reading it plays all steps again and drops what does not follow the rules. Restoring adds to what is there; for the same picture the later game stays. Own pictures are stored as their drawing, under its level; the photo itself is not kept.
