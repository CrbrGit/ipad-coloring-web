# Picture library for the colouring app

You put pictures into a folder. This small container turns each into a drawing and writes the list that the apps read. The apps take both from the pictures repository on GitHub, where `scripts/publish.sh` puts the finished library, so the container can run on any computer, once: the paths below next to a web app are only an example. The folder may be the same as the jigsaw's.

It runs on AMD and ARM, opens no port and has no network access. It only reads your pictures and never changes them.

## Set up

1. Run `scripts/pack.sh` and copy `.work/library` to a folder outside the web server's folders.
2. In `compose.yaml`, change the two paths left of the colons:

   | Path | Meaning |
   |---|---|
   | `/srv/pictures` | where you put your pictures |
   | `/var/www/html/coloriage/library` | the result: must be the folder `library` next to the web app's `index.html` |

3. Create both folders before the first start; otherwise Docker creates them for root. The user in `compose.yaml` (1000) must be able to read the first and write the second:

       sudo mkdir -p /srv/pictures /var/www/html/coloriage/library
       sudo chown 1000:1000 /srv/pictures /var/www/html/coloriage/library

4. Start it, in one of two ways:

       # Watch the folder all the time and start again with the server
       docker compose up -d --build

       # Or only when you added something: prepare it, then stop
       docker compose run --rm --build coloring-library /input /output --once

   Do not use both at the same moment.

5. Check: `https://<your address>/coloriage/library/catalog.json` must show a list. The apps look for it when they are opened, at most once an hour while they stay open.

With Apache nothing else is needed. If the result should lie elsewhere, use for example `Alias /coloriage/library /srv/coloring-library` with a matching `<Directory>` that has `Require all granted`.

## Add pictures

- The first folder is the category, the file name is the title: `Animals/Red fox.jpg`. Folders below that are ignored for the category.
- `Nature`, `Animals`, `Cities`, `Art`, `Space` and `Food` (or `Animaux`, `Villes`, `Espace`, `Cuisine`) are the app's own categories. Any other name, such as `Family`, becomes a new one. Pictures outside a folder appear under "Other".
- The newest pictures come first. Those added together are sorted by category and title.
- Names a camera gives, such as `IMG_1234`, are not shown as titles.
- JPEG, PNG, WebP, TIFF and HEIC, up to 200 MB and 150 megapixels. The longest side must have at least 800 pixels and be at most three times the other one.
- Optional: titles per language and credits, in a file of the same name, `Animals/Red fox.json`:

      {"title": {"en": "Red fox", "fr": "Renard roux"}, "author": "Name", "source": "https://…", "license": "CC0"}

- Pages of colouring books, black lines on white, are recognised. They keep their lines, are for free colouring, and also appear under "Line Drawings".
- Pictures in whose drawing things are hard to recognise are left out, often more than half: foliage, moss, crowds, fog, glass, dark paintings. `docker compose logs` says why. To have one anyway, add `"coloring": true` to its `.json` file, or `"coloring": false` to leave one out. Pictures of either folder can also be left out by their ids from `catalog.json`, one at the start of each line of `left-out.txt` in the second folder.

**Whoever can open the app's address can also see these pictures.**

The drawing and the small picture take about 0.08 MB together. The photo itself is not published. On a small ARM computer one picture may take 5 to 20 seconds; `WORKERS` in `compose.yaml` allows several at a time, each with a processor and about 200 MB.

### Pictures for the colouring app only

When the jigsaw reads the same folder, put pages of colouring books and the like into a second one, laid out the same way. In `compose.yaml` add a volume, such as `- /srv/pictures-coloring:/coloring:ro`, and `COLORING_ONLY: /coloring` under `environment`. If either folder had pictures and is suddenly empty, the container changes nothing until it has some again.

## Rename, replace, remove

- Renaming or moving a picture changes its title or category; drawings in progress are not disturbed.
- Replacing the content of a file counts as removing the old picture and adding a new one.
- After removing a picture it is no longer offered. Drawings in progress and results with it stay on the iPad.
- If the input folder is completely empty, nothing is removed, in case it is only not mounted. To really remove everything, stop the container and empty the result folder, including the hidden `.state.json`.

## Update

- **The web app:** unpack the new version over the old one and leave the folder `library` alone. If it got lost, start the container: it makes everything again.
- **The container:** replace its files, keep your paths in `compose.yaml`, and run `docker compose up -d --build`.

## Change the address

What the player did is stored on the iPad for one address. Create a backup in the app's settings, open the new address, add it to the Home Screen and restore the backup there.

## When something is wrong

`docker compose logs` names every picture that was added or left out, and why.

| Message or effect | Reason |
|---|---|
| `User 1000 may not write to /output` | Owner of the result folder, see step 3 |
| `the input folder is empty; nothing is removed` | Wrong path, or the disk is not mounted |
| `left out …: too small` or `too narrow` | See the limits above |
| `left out …: things in it are hard to recognise`, `too many tiny areas`, `hardly anything to colour in` or `almost the same colour` | It would be no pleasure; see `"coloring": true` above |
| `left out …: stopped with -9, perhaps out of memory` | Picture too large for `mem_limit`; raise it or shrink the picture |
| A picture that was left out is not tried again | It is, as soon as the file changes |
| New pictures do not appear in the app | Look at `catalog.json` as in step 5; then close and open the app |

The container looks every 60 seconds (`WATCH_SECONDS`) and takes a file once it stopped changing, so copying large files is safe.
