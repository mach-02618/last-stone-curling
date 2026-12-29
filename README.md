[![make.fun · best-curling-game-20261228-2125](https://make.fun/badge/best-curling-game-20261228-2125.svg)](https://make.fun/bounty/best-curling-game-20261228-2125?utm_source=github&utm_medium=readme&utm_campaign=best-curling-game-20261228-2125)
[![rank](https://make.fun/badge/best-curling-game-20261228-2125/mach-02618/last-stone-curling/rank.svg)](https://make.fun/bounty/best-curling-game-20261228-2125/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-curling-game-20261228-2125)
[![reward](https://make.fun/badge/best-curling-game-20261228-2125/mach-02618/last-stone-curling/reward.svg)](https://make.fun/bounty/best-curling-game-20261228-2125?utm_source=github&utm_medium=readme&utm_campaign=best-curling-game-20261228-2125)

# Last Stone Steals the House — sweep, curl, takeout

A complete curling match in the browser: you skip **Ember** against the
**Glacier** AI over 4 ends, 6 stones each, with the hammer, guards, draws,
hit-and-rolls and takeouts. It opens in an attract demo (two AI skips trading
shots); press any key or click to take the hammer yourself.

Built for the make.fun bounty
["Make the best curling game"](https://make.fun/bounty/best-curling-game-20261228-2125).

## Play

Serve the folder and open the game (static files, no build, no network):

```sh
node serve.ts        # then open http://localhost:8080
```

- **Aim** with the mouse (← → fine aim). The dotted line is the true
  simulated path, curl included, with the projected stop marked.
- **Weight** with ↑ ↓ or the wheel: ~38 guard, ~50 draw to the button,
  78+ takeout. The panel names the weight you have set.
- **Turn** with Q / E: the stone curls toward its rotation, most as it slows.
- **Deliver** with Space, the button, or drag back on the ice and release.
- **Sweep** by holding Space / mouse while your stone slides: friction
  −45%, curl held to 18%. Sweep to carry a light draw past the guard, or to
  hold a takeout on its line. Two sweepers work the brushes and leave a
  polished trail on the ice.
- **C** house camera · **P** pause · **H** help · **M** mute · **R** restart.

Scoring is the sport's own: the closest stone to the button wins the end,
1 point for every stone nearer than the opponent's best; a blank end keeps
the hammer, and the scoring team gives it up. End settlement measures every
counting stone to the centimetre. A delivered stone that never crosses the
hog line is removed; stones past the back or side lines are out.

## Why it plays like curling

- **Physics, not animation.** Fixed-step (240 Hz) sliding friction, late
  curl that grows as the stone slows, equal-mass collisions with
  restitution and spin transfer. Stones rest where physics says.
- **Sweeping bends the shot.** It cuts friction and holds the line, so the
  weight you set and the brushes together decide the result.
- **The Glacier skip searches real shots** through the same physics —
  draws, guards, freezes, hit-and-rolls, takeouts — evaluates the settled
  sheet (points, shot stone, centre guards, hammer shape), then adds a
  seeded wobble so it is sharp but beatable. It sweeps its own light draws.
- **Deterministic and verifiable.** The scoreboard carries three badges:
  the match **seed**, a **replay hash** of seed + throw log + settled sheet,
  and the **physics step count**. Same seed, same throws, same hash —
  `tests/physics.test.mjs` proves it, along with curl direction, sweep
  carry, takeouts, hog-line removal and house scoring.
- **Sound is synthesised** with WebAudio: sliding granite, stone clacks,
  brush swishes, end chimes. No audio files, no images, no fonts, no
  network requests anywhere.

The sheet is compressed along its length (17 m hack-to-tee) so the whole
rink, house and both teams read at a glance from above; ring sizes, widths
and scoring stay true to the sport.

## Repository layout

- `game/index.html` + `game/style.css` — page and scoreboard.
- `game/src/physics.js` — pure deterministic physics and scoring (Node-testable).
- `game/src/ai.js` — the Glacier skip's shot search and evaluation.
- `game/src/render.js` — canvas rink, stones, sweepers, brush trail, measurement.
- `game/src/game.js` — match flow, input, attract demo, HUD.
- `game/src/shots.js` — screenshot presets (`?shot=cover|sweep|house|settlement`),
  composed with the game's own physics and renderer.
- `game/src/audio.js` — WebAudio synthesis. `game/src/rng.js` — seeded PRNG + hash.
- `main.ts` — Node 22 hand-in: copies `game/` and `screenshots/` to the
  output directory and writes `dossier.json` via `vendor/makefun-game.ts`
  (the kit's library, copied byte for byte — do not edit).
- `serve.ts` — tiny static server for local play.
- `screenshots/` — four real renders of the game (cover: last stone with the
  brushes on it; sweeping a draw; counting the house; end settled).
- `tests/physics.test.mjs` — `node tests/physics.test.mjs` (9 checks).
- `LICENSE` — MIT.
