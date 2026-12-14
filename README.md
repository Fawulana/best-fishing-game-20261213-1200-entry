# Emberfin Cove — One Day at the Lantern Dock

[![make.fun · best-fishing-game-20261213-1200](https://make.fun/badge/best-fishing-game-20261213-1200.svg)](https://make.fun/bounty/best-fishing-game-20261213-1200?utm_source=github&utm_medium=readme&utm_campaign=best-fishing-game-20261213-1200)
[![rank](https://make.fun/badge/best-fishing-game-20261213-1200/Fawulana/best-fishing-game-20261213-1200-entry/rank.svg)](https://make.fun/bounty/best-fishing-game-20261213-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-fishing-game-20261213-1200)
[![reward](https://make.fun/badge/best-fishing-game-20261213-1200/Fawulana/best-fishing-game-20261213-1200-entry/reward.svg)](https://make.fun/bounty/best-fishing-game-20261213-1200?utm_source=github&utm_medium=readme&utm_campaign=best-fishing-game-20261213-1200)

An original, complete fishing game that plays offline in a desktop browser from
static files — no build step, no network, no libraries. One canvas, one day:
cast at dawn from a lantern-lit dock, watch the shadows circle your lure, strike
on the bite, and fight each fish home on a line-tension meter. Sell the bucket
at the dockside shop, upgrade your rod, line, lure and cooler, keep a catch log
of what the day was worth, and be ready at dusk — that is when the Glass Eel,
the Old Kingfisher, and (if the first star is kind) the Starfall Carp rise.

## How to play

Serve the `game/` folder with any static file server and open `index.html`
(for example `npx serve game`, or just open the file in Chrome).

- **Aim** with the mouse — the dotted arc previews your cast.
- **Hold** click / Space to charge cast power, **release** to throw.
  Long casts reach deep water where the rare shadows cruise.
- **Wait** while a shadow circles the lure. It will nibble to tease you —
  do not strike at nibbles.
- **Strike** the instant the red **!** flashes and the bobber dives
  (click or Space).
- **Fight**: hold to reel, release when line tension runs into the red
  (past it, the line snaps), lean with **A / D** in the direction the fish
  runs, and reel hard while it rests. Fish leap, run, and tire.
- **B** — dockside shop: sell the bucket, buy tackle upgrades.
- **L** — catch log: every catch counted, with weights, values, and the
  day's running worth. **H** help, **P** pause, **R** new day, **M** mute.

A day runs 06:20 → 20:00 (about eight minutes). The sky, sun, water and
lanterns follow the clock; ten original species from Minnow Sprite to
Starfall Carp each have their own colours, patterns, depths and fight.
Sound is synthesized live with WebAudio — casts, splashes, reel clicks,
bite chimes and catch fanfares, no audio files.

## What's inside

- `game/index.html` — the page (1280×720 canvas, scales to the window).
- `game/src/main.js` — the whole game: seeded RNG, species and shop data,
  cast/bite/fight simulation, procedural scenery and fish art, HUD, panels,
  synth sound, and `?shot=1..4` staging poses used for the screenshots.
- `screenshots/` — four real renders of the game's own code: a dawn hook-up
  with the fish leaping on the line, a red-line fight, a counted catch card,
  and the dockside shop at dusk showing what the day was worth.
- `main.ts` — hands the game in: copies `game/` and `screenshots/` to
  `/output` (or `MAKEFUN_OUTPUT_DIR`) and writes `dossier.json` via
  `vendor/makefun-game.ts`, copied unchanged from the competition kit.

MIT licensed — see `LICENSE`.
