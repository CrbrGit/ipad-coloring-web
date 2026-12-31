# Colouring for the web

**Play it: https://crbrgit.github.io/ipad-coloring-web/**

An iPad colouring app as a web app, usable offline from the Home Screen. It turns illustrations, prints and photos into drawings and tells how difficult each one is. Colour by numbers or freely, also pages of colouring books, own photos, hints, gallery with a replay of each finished drawing, statistics, backup file. English and French. No ads, no purchases, no tracking.

No server code, no build step, no libraries. Apart from its own server the app only connects to GitHub, for the pictures. A sister of the [jigsaw web app](https://github.com/CrbrGit/ipad-jigsaw-web), with the same pictures and the same way of publishing.

| ![The list of drawings](docs/drawings.jpg) | ![A page to colour by numbers](docs/page.jpg) |
|---|---|

## Publish

Every push to `main` that passes the tests is published on GitHub Pages. For a server of your own:

Copy the contents of `site/` (about 5 MB) to any folder of a web server with **HTTPS and a certificate the iPad trusts**, and correct types for `.js` and `.webmanifest` files.

On the iPad: open the address in Safari, Share, Add to Home Screen. Open it from the icon while online and wait until Settings shows "Ready to play without internet". Everything the player creates stays on the iPad and belongs to the address: keep it, and make a backup in Settings now and then. Deleting the icon deletes the drawings too.

## More pictures

The app takes its pictures from [ipad-coloring-pictures](https://github.com/CrbrGit/ipad-coloring-pictures). The address is fixed in `site/js/addresses.js` and `index.html`, so that only a new version of the app can change it. The program in this repository's `library/` turns ordinary pictures into such a library, as a small container without network access: see **[library/README.md](library/README.md)**. Then `scripts/publish.sh FOLDER` shows what would change in the pictures repository, and with `--push` publishes it.

With more than 150 pictures, all small versions are stored on the iPad, and the drawings of those in progress, the 30 opened last and the next 50 of the day; the others load when opened. A drawing in progress never depends on the library.

## Change

After any change in `site/`, run `scripts/stamp.py`: devices fetch the new version in the background and use it at the next launch. When `site/js/treatment.js` changes the drawings, raise its `EDITION`; the container then makes its drawings again, and the samples for the tests have to be made again too: `tests/samples.py`.

| Part | Where |
|---|---|
| From photo to drawing | `site/js/treatment.js`, used by the browser and the container |
| Rules | `site/js/game.js`, `days.js` |
| Page: touch, drawing, zoom, replay | `site/js/sheet.js`, `drawing.js` |
| Screens | `site/js/pages.js`, `setup.js`, `play.js`, `crop.js` |
| Stored data and backup | `site/js/store.js`, `backup.js` |
| Offline | `site/sw.js`, `site/js/offline.js` |
| Texts | `site/js/texts.js` |
| Rules and file formats in words | [docs/SPEC.md](docs/SPEC.md) |
| Specification of the [iPad app](https://github.com/CrbrGit/ipad-coloring) | [docs/IPAD-APP.md](docs/IPAD-APP.md) |

Tests: `scripts/test.sh prepare` once, then `scripts/test.sh`, or `scripts/test.sh play` for one suite. They need only Docker and Python, and run in WebKit, Safari's engine. On GitHub they run at every push; started there by hand, also one with the real pictures.

The app comes without pictures; they are in the library. Author, source and licence of each are in its list and in the app, under "About this picture".

## Licence

The code is under the [MIT licence](LICENSE). Pictures are not part of it: each keeps its own licence. Those used by the tests are listed with theirs in `tests/library/catalog.json`.
