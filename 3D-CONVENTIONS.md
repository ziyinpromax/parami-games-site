# 3D Games — shared conventions (all 12 games)

Every game is a real 3D game using Three.js r128, vendored ONCE as
`lib/three.min.js` (603 KB, UMD, global `THREE`) and shared by all games.
Never a CDN at runtime, never 12 copies. A tiny shared helper lives in
`lib/g3.js` (renderer, sunset scene, swipe, best-score).

## Page shape (same for every game)

- One self-contained `<game>.html` at the site root: HTML shell + inline
  `<script>` game code. Loads, in order:
  `<script src="lib/three.min.js"></script>`,
  `<script src="lib/g3.js"></script>`, then the inline script.
- Same shell as the 2D games: dark background, Burmese `<h1>`, score bar
  (အမှတ် / အကောင်းဆုံး), canvas wrap, game-over overlay with
  "ထပ်ဆော့မည်" button, hint line, "ဂိမ်းစာရင်းသို့ ပြန်သွားမည်" back link.
- Viewport meta: `width=device-width, initial-scale=1, maximum-scale=1,
  user-scalable=no` (same as the other pages).
- No external URLs anywhere (no http(s) script/link/import, no CDN).
- Original low-poly art only — never Subway Surfers, Minecraft or any
  other game's assets, characters or names. Boxes, spheres, cylinders,
  cones: procedural shapes with flat Lambert colors.

## Three.js r128 rules

- Geometries: `BoxGeometry`, `SphereGeometry`, `CylinderGeometry`,
  `ConeGeometry`, `PlaneGeometry`, `TorusGeometry` (all BufferGeometry
  based in r128). Materials: `MeshLambertMaterial` (default, cheap) or
  `MeshBasicMaterial`. Lights: `HemisphereLight` + `DirectionalLight`.
- Shadows OFF (his phone is a Helio G99 — keep it fast). Pixel ratio
  capped at 2 (`G3.renderer` does this). Reuse geometries/materials;
  modest object counts; no per-frame allocations in the loop.
- Renderer creation MUST be guarded: `G3.renderer(canvas)` returns null
  when WebGL is unavailable — the game logic still runs (score, state,
  test hooks) and the page shows a plain Burmese message instead of
  crashing. The headless tests run the game with a stubbed THREE.

## Logic / test hooks (required in every game)

- Game logic must use plain JS `Math` — never `THREE.MathUtils` or other
  THREE helpers in logic paths — so the logic runs identically when THREE
  is stubbed in tests.
- Expose `window.__game` with at least: `{ state, start() }` where
  `state` has `running` (bool), `score` (number), `gameOver` (bool).
  Add the game's own actions (e.g. runner: `moveLeft/moveRight/jump/
  slide`; racer: `steer(dir)`; shooter: `fire()`; etc.) and a way for a
  test to force the key events (collision, coin/score, win/lose) without
  waiting for real time — e.g. an `update(dt)` step function the test can
  call, and spawn functions the test can call directly.
- Touch controls via `G3.swipe` where the game fits (runner, racer,
  fruit); tap/click + drag where it fits (blocks, match3, bubble,
  mines, tower, tetris, ludo, soccer, shooter). Keyboard arrows for
  testing.
- Best score in `localStorage` under `parami-<game>-best` (same keys as
  the 2D games, so existing best scores carry over).
- Burmese UI text only (score, game over, restart, hints). Keep the
  game's mechanics, scoring and Burmese strings from its 2D version —
  read the current file first, preserve the game, rebuild the view in 3D.
  File names never change (games.json and tiles keep working).

## Look

- Sunset dusk palette (`G3.sunsetScene`): purple sky, warm orange sun,
  neon accents. Smooth low-poly, never blocky/pixel style, never flat
  2D sprites on boxes pretending to be 3D.
- Portrait-friendly, 2400x1080 friendly, touch-first.

## Runner visual rebuild (2026-12-03 — user rejected the boxy look)

- The runner is the visual proof: smooth rounded character (sphere head/
  ellipsoid torso, cylinder limbs, cap + backpack, clear face direction),
  detailed trains (rounded roof + nose, side windows, windshield,
  headlights, stripe, wheels), buildings with canvas-generated lit-window
  textures, gradient sunset sky plane, fuller palms, spinning gold coins
  with a shining rim.
- Shadows are cheap blob shadows (flat dark ellipses on the ground, one
  under the player that shrinks/fades on jump, one under each low/barrel/
  train obstacle) — NO shadow maps, the phone is a Helio G99.
- Canvas textures are drawn on the site (original art): sky gradient,
  building windows, hurdle stripes, gantry chevrons. The gameplay
  (constants, collision, hooks, best key) is untouched by a visual rebuild.
