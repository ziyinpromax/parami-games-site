# Parami Online Game — account backend (deploy-ready, NOT deployed yet)

Cloudflare Worker + KV for username/password accounts: register, login,
logout, session tokens, per-user favorites and best scores. The site
(`index.html`, `WORKER_URL`) already talks to it — but `WORKER_URL` is empty
until this Worker is deployed, and the site says so honestly ("အကောင့်စနစ်
မချိတ်ရသေးပါ").

## What it stores

- KV binding `AUTH_KV`. Keys: `user:<name>`, `session:<token>`,
  `fav:<name>`, `score:<name>`.
- Passwords are NEVER stored in plaintext: salted SHA-256, 1000 rounds
  (WebCrypto `subtle.digest`), random 16-byte salt per user.
- Sessions: crypto-random 32-byte tokens, KV TTL 30 days.

## Deploy (waits for the account choice)

The user picks ONE of these (one-account-per-app rule; Hiddify is the
shared exception only by his explicit choice):

1. **New dedicated Cloudflare account** for Parami Online Game (his usual
   rule) — he creates the account, then the deploy runs on it.
2. **Hiddify account** (Ziyin4540@gmail.com) — already hosts Family
   Locator, Bandwidth and the Story Worker; only if he explicitly chooses
   it for this app too.

Steps, whichever account is chosen:

1. Create a KV namespace named `parami-games-auth` on that account
   (dashboard → Workers & Pages → KV, or `wrangler kv namespace create
   parami-games-auth`). Paste its id into `wrangler.toml` as `id`.
2. Deploy the script (from this directory):
   `npx wrangler deploy`
   (log in with the chosen account first: `npx wrangler login`).
   Or deploy through the registered Cloudflare connector for that
   account, with the `AUTH_KV` binding attached.
3. Enable the workers.dev subdomain on the account if it is not on yet
   (dashboard → Workers & Pages → the Worker → Settings → Triggers).
   The URL will be `https://parami-games-auth.<subdomain>.workers.dev`
4. Set `WORKER_URL` in `../index.html` to that URL (top of the script,
   `var WORKER_URL = '...';`), commit and push. The site then shows the
   login box for real.
5. Verify live: open the Worker URL in a browser — it must return
   `{"ok":true,"service":"parami-games-auth"}`. Then register a test
   account on the site and log in; the header must show the username.

## Test locally (no deploy needed)

`node test-worker.mjs` — runs the real `worker.js` handler against a mock
KV. All checks must pass (register/login/favorites/scores/logout, no
plaintext password stored). The main test suite also runs this file.

## Honest limits

- Password hashing is salted SHA-256 (1000 rounds), not bcrypt/scrypt —
  adequate for a games portal, not for banking.
- No login rate limiting yet (optional hardening: count failed logins per
  username in KV and lock for 10 minutes after 5 fails).
- Sessions last 30 days; there is no password-reset flow yet (a forgotten
  password cannot be recovered — the account must be re-created).
- Game pages do NOT submit scores yet: the portal shows server best
  scores when they exist, but each game still keeps its best score in the
  browser's localStorage only. Wiring game-over score submission is the
  next step after the Worker deploys.
- KV reads are eventually consistent: a favorite/score written on one
  request can take a few seconds to appear on another.
