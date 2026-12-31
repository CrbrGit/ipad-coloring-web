# The iPad app

Specification of the [iPad app](https://github.com/CrbrGit/ipad-coloring), written before it was built. It should do what the web app does; [SPEC.md](SPEC.md) holds the rules and file formats, this document only what is particular to the app.

## Frame

- iPadOS 26 or later. Target: iPad Air 3 (A12, 3 GB memory, 2224 × 1668, 60 Hz).
- Swift 6, SwiftUI for screens. No packages from others, no ads, purchases or tracking. Network only to the picture library on GitHub; its address is fixed in the app (`LibraryURL`).
- English and French, other languages see English. Texts from `site/js/texts.js`.
- Same structure as the jigsaw app: package `ColoringCore` without user interface, app target, `project.yml` for XcodeGen, built by a GitHub workflow that runs only when started by hand.

## Parts

| Part | How |
|---|---|
| `Drawing`, `Game` | Port of `game.js`, `Codable`, value types. Reads zlib with `Compression` (raw deflate: skip the 2 byte header and the 4 byte checksum at the end) and checks everything as `checkedDrawing` does. |
| Treatment of own photos | `treatment.js` unchanged in `JavaScriptCore`, off the main thread, pixels as a typed array. It has no browser dependency; `export` must be removed when bundling. JavaScriptCore inside an app runs without the JIT compiler, so it may take well over ten seconds: measure first. If over 20, port it to Swift and compare with test vectors made by the JavaScript. |
| Line drawings | `isLineDrawing` and `lineDrawing` of the same file. The ink is one `CGPath`, filled over the areas in both bitmaps. |
| Day's drawing | `Daily` from `JigsawCore`. |
| Library | `Library` from the jigsaw app, with one `.bin` file per picture in place of one `.jpg`. Same rules for what is stored. |
| Data | SwiftData: `SavedGame`, `FinishedDrawing`, `OwnPicture`; drawings and small pictures as external storage. |

## The page

A `UIView` in `UIViewRepresentable`, drawn with Core Graphics, not a view per area:

- One `CGPath` per area and one with all lines, made once in the background.
- Two layers as in `sheet.js`: the whole page as a bitmap of 2048 pixels, always there, and an exact bitmap of the visible part made off the main thread when the fingers rest. While moving, only the layers' transforms change. That keeps 60 frames per second whatever the number of areas.
- Filling: a `CAShapeLayer` with the area's path as mask over a growing circle, 0.3 seconds, then drawn into both bitmaps.
- Finding the area: `CGPath.contains` for areas whose box holds the point, then the same rings of points around the finger as `Shapes.near`.
- `UIPinchGestureRecognizer`, `UIPanGestureRecognizer` (one or two fingers), tap, long press (0.48 seconds). Apple Pencil behaves like a finger; hover shows the area below it.

## Screens

Drawings, My Photos, Finished, Settings as tabs, like the web app. Setup as a sheet with the picture half drawn, half coloured. Palette as a horizontal `ScrollView` of pots, 60 points, with progress rings. `ColorPicker` for free colours, `PhotosPicker` and file import for own pictures, `ShareLink` for the finished picture and for a film of the replay (`AVAssetWriter`, 6 seconds, 1080p; not in the web app).

System features to use: Dynamic Type, VoiceOver (each pot says number and progress; areas are reachable by a custom rotor in the order of the hint), Reduce Motion, dark mode for all screens but the page, haptics only where the device has them.

## Data exchange

Reads and writes the backup format of the web app, so that a player can move from one to the other.

## Tests

- `ColoringCore`: the rules from `tests/rules.test.mjs`, all sample drawings in `tests/library` valid and drawn without gaps, vectors for the treatment, a web backup as a fixture.
- App: fill by numbers to the end, free colouring with undo, continue after restart, own photo, server unreachable, French, upright and sideways, screenshots of each.
- Speed, with 750 areas on the iPad Air 3: 60 frames per second while moving, exact picture within 0.1 seconds after the fingers rest, opening a drawing in under 0.5 seconds, less than 300 MB of memory.

## Open

Name and icon in the store, licence of the code, and the way to install it: the same questions as for the jigsaw app, to be answered together.
