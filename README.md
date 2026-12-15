# Parami Online Game — site

Parami's own free HTML5 games. Played instantly online — no download, no ads.

- Portal: `index.html` (renders genre sections from `games.json`)
- 13 original games, all real 3D (Three.js r128 vendored once as
  `lib/three.min.js`, shared by every game — no CDN at runtime) with a
  small shared helper `lib/g3.js` (renderer, sunset scene, swipe,
  best-score). Conventions in `3D-CONVENTIONS.md`. All art is original
  low-poly procedural shapes — never Subway Surfers or any other game's
  assets (the runner is our own low-poly endless runner, NOT Subway
  Surfers). Each game keeps its mechanics, Burmese UI and file name, and
  exposes `window.__game` test hooks (state/score/start + actions).
- Parami Blocks (`parami-blocks.html`): Roblox-style blocky town game —
  avatar customization, training missions (push-ups/treadmill/weights),
  soccer, stairs-tower obby, championship race, trophy finale and a
  build-your-own plot, with the Locked-In Town cast (Huss, grandma,
  mayor, Burger friend, lazy townsfolk). Save data in localStorage.
- Tile covers are original PIL-drawn art in `tiles/`
- Genres (6): racing (ပြိုင်ကား), puzzle (ပဟေဠိ), action (ပစ်),
  sports (အားကစား), board (ဘုတ်ဂိမ်း), strategy (ဗျူဟာ)
- Accounts: username/password login via the Cloudflare Worker
  `parami-games-auth` (Hiddify account, deployed 2026-12-03) —
  `cloudflare-worker/` has the source, tests and deploy notes. The Worker
  stores salted password hashes (never plaintext), session tokens,
  per-user favorites and best scores in KV.
- Live: https://ziyinpromax.github.io/parami-games-site/
