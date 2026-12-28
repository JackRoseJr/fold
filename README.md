# Learn to fold

Origami you can fold along with, step by step, on realistic paper.

The start page is a bookcase of finished models. Pick one and it opens on an oak table: a dashed line shows where to fold, an arrow shows which way, and then the paper folds itself. Play it through, stop after each fold, repeat a fold, slow it down, or turn the table to look from another side. Creases from earlier folds stay in the paper.

- Origami models: animals, flowers, boxes, hats, envelopes, ornaments and more
- 500 paper airplanes
- 100 folding techniques, each with its own lesson

## Run it

It is a plain website with nothing to install or build. It has to be opened through a web server, not by double-clicking the file:

```
python3 -m http.server 8000
```

Then open http://localhost:8000 in a recent version of Chrome, Edge, Safari or Firefox.

To put it online with GitHub Pages, go to **Settings > Pages** and choose the `main` branch and the root folder.

## What is where

| File | What it does |
| --- | --- |
| `fold.js` | Paper geometry: every fold is worked out from the shape of the sheet |
| `paper.js` | Turns folds into moving 3D paper |
| `stage.js` | Light, shadows, paper and table (WebGL 2) |
| `prints.js` | Paper colours and patterns |
| `models.js`, `origami.js`, `planes.js`, `techs.js` | The models, airplanes and techniques |
| `dsl.js` | The short notation the models are written in |
| `sims.js`, `sims/` | Worked-out shapes for folds that move in 3D |
| `data/` | The words for every step |
| `app.js`, `index.html` | The bookcase and the lesson player |

## Credits

Produced by Jack Orville Rose Jr.

Fonts: Caprasimo and Figtree, under the SIL Open Font License (see `fonts/`). The oak table picture is public domain (CC0).
