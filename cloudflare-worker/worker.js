// Parami Online Game — account backend (Cloudflare Worker + KV).
//
// Endpoints (all JSON):
//   GET  /            health -> {"ok":true,"service":"parami-games-auth"}
//   POST /register    {username, password} -> 201 {ok:true}
//                     400 bad_username (3-20 chars, letters/digits/_ only)
//                     400 bad_password (fewer than 6 chars)
//                     409 username_taken
//   POST /login       {username, password} -> 200 {ok:true, token, username, expiresAt}
//                     401 user_not_found / wrong_password
//   POST /logout      Authorization: Bearer <token> -> {ok:true}
//   GET  /me          Authorization: Bearer <token> -> {ok:true, username}
//   GET  /favorites   (auth) -> {ok:true, favorites:[gameId...]}
//   POST /favorites   (auth) {gameId, fav} -> {ok:true, favorites:[...]}
//   GET  /scores      (auth) -> {ok:true, scores:{gameId: best}}
//   POST /score       (auth) {gameId, score} -> keeps the max -> {ok:true, best}
//
// Passwords are NEVER stored in plaintext: salted SHA-256 (1000 rounds,
// WebCrypto subtle.digest) with a random 16-byte salt per user. Sessions are
// crypto-random 32-byte tokens in KV with a 30-day TTL.
// KV binding: AUTH_KV. KV keys: user:<name>, session:<token>,
// fav:<name>, score:<name>.

const GAME_IDS = ['blocks', 'racer', 'shooter', 'runner', 'match3', 'bubble',
  'soccer', 'mines', 'fruit', 'tower', 'tetris', 'ludo'];
const SESSION_TTL = 30 * 24 * 3600; // 30 days, seconds
const USER_RE = /^[a-zA-Z0-9_]{3,20}$/;

function cors() {
  return {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
  };
}

function json(data, status) {
  return new Response(JSON.stringify(data), {
    status: status || 200,
    headers: Object.assign({ 'Content-Type': 'application/json' }, cors()),
  });
}

function bytesToHex(bytes) {
  let s = '';
  for (let i = 0; i < bytes.length; i++) s += bytes[i].toString(16).padStart(2, '0');
  return s;
}

function hexToBytes(hex) {
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i++) out[i] = parseInt(hex.substr(i * 2, 2), 16);
  return out;
}

function safeEqual(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

// Salted SHA-256, 1000 rounds: round 0 hashes salt || password, later rounds
// hash the previous digest. Same input always gives the same output.
async function hashPassword(password, saltHex) {
  const salt = hexToBytes(saltHex);
  const pw = new TextEncoder().encode(password);
  const first = new Uint8Array(salt.length + pw.length);
  first.set(salt, 0);
  first.set(pw, salt.length);
  let digest = await crypto.subtle.digest('SHA-256', first);
  for (let i = 1; i < 1000; i++) digest = await crypto.subtle.digest('SHA-256', digest);
  return bytesToHex(new Uint8Array(digest));
}

async function authUser(request, env) {
  const h = request.headers.get('Authorization') || '';
  const m = h.match(/^Bearer\s+(\S+)$/);
  if (!m) return null;
  const raw = await env.AUTH_KV.get('session:' + m[1]);
  if (!raw) return null;
  let s;
  try { s = JSON.parse(raw); } catch (e) { return null; }
  if (!s.username || !s.expiresAt || s.expiresAt < Date.now()) return null;
  return s.username;
}

async function readBody(request) {
  try { return await request.json(); } catch (e) { return {}; }
}

async function handleRegister(env, body) {
  const username = String(body.username || '').toLowerCase();
  const password = String(body.password || '');
  if (!USER_RE.test(username)) return json({ ok: false, error: 'bad_username' }, 400);
  if (password.length < 6 || password.length > 128) return json({ ok: false, error: 'bad_password' }, 400);
  const key = 'user:' + username;
  if (await env.AUTH_KV.get(key)) return json({ ok: false, error: 'username_taken' }, 409);
  const saltBytes = new Uint8Array(16);
  crypto.getRandomValues(saltBytes);
  const salt = bytesToHex(saltBytes);
  const hash = await hashPassword(password, salt);
  await env.AUTH_KV.put(key, JSON.stringify({ salt: salt, hash: hash, createdAt: Date.now() }));
  return json({ ok: true }, 201);
}

async function handleLogin(env, body) {
  const username = String(body.username || '').toLowerCase();
  const password = String(body.password || '');
  const raw = await env.AUTH_KV.get('user:' + username);
  if (!raw) return json({ ok: false, error: 'user_not_found' }, 401);
  let u;
  try { u = JSON.parse(raw); } catch (e) { return json({ ok: false, error: 'user_not_found' }, 401); }
  const hash = await hashPassword(password, u.salt);
  if (!safeEqual(hash, u.hash)) return json({ ok: false, error: 'wrong_password' }, 401);
  const tokenBytes = new Uint8Array(32);
  crypto.getRandomValues(tokenBytes);
  const token = bytesToHex(tokenBytes);
  const expiresAt = Date.now() + SESSION_TTL * 1000;
  await env.AUTH_KV.put('session:' + token,
    JSON.stringify({ username: username, expiresAt: expiresAt }),
    { expirationTtl: SESSION_TTL });
  return json({ ok: true, token: token, username: username, expiresAt: expiresAt });
}

async function handleLogout(request, env) {
  const h = request.headers.get('Authorization') || '';
  const m = h.match(/^Bearer\s+(\S+)$/);
  if (m) await env.AUTH_KV.delete('session:' + m[1]);
  return json({ ok: true });
}

async function getFavs(env, username) {
  const raw = await env.AUTH_KV.get('fav:' + username);
  if (!raw) return [];
  try { const a = JSON.parse(raw); return Array.isArray(a) ? a.filter(function (x) { return GAME_IDS.indexOf(x) >= 0; }) : []; }
  catch (e) { return []; }
}

async function getScores(env, username) {
  const raw = await env.AUTH_KV.get('score:' + username);
  if (!raw) return {};
  try { const o = JSON.parse(raw); return (o && typeof o === 'object') ? o : {}; }
  catch (e) { return {}; }
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const path = url.pathname.replace(/\/$/, '') || '/';
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: cors() });
    }
    if (path === '/' && request.method === 'GET') {
      return json({ ok: true, service: 'parami-games-auth' });
    }
    if (path === '/register' && request.method === 'POST') {
      return handleRegister(env, await readBody(request));
    }
    if (path === '/login' && request.method === 'POST') {
      return handleLogin(env, await readBody(request));
    }
    if (path === '/logout' && request.method === 'POST') {
      return handleLogout(request, env);
    }
    const username = await authUser(request, env);
    if (path === '/me' && request.method === 'GET') {
      if (!username) return json({ ok: false, error: 'unauthorized' }, 401);
      return json({ ok: true, username: username });
    }
    if (path === '/favorites' && request.method === 'GET') {
      if (!username) return json({ ok: false, error: 'unauthorized' }, 401);
      return json({ ok: true, favorites: await getFavs(env, username) });
    }
    if (path === '/favorites' && request.method === 'POST') {
      if (!username) return json({ ok: false, error: 'unauthorized' }, 401);
      const body = await readBody(request);
      const gameId = String(body.gameId || '');
      if (GAME_IDS.indexOf(gameId) < 0) return json({ ok: false, error: 'bad_game' }, 400);
      const favs = await getFavs(env, username);
      const i = favs.indexOf(gameId);
      if (body.fav === true && i < 0) favs.push(gameId);
      if (body.fav === false && i >= 0) favs.splice(i, 1);
      await env.AUTH_KV.put('fav:' + username, JSON.stringify(favs));
      return json({ ok: true, favorites: favs });
    }
    if (path === '/scores' && request.method === 'GET') {
      if (!username) return json({ ok: false, error: 'unauthorized' }, 401);
      return json({ ok: true, scores: await getScores(env, username) });
    }
    if (path === '/score' && request.method === 'POST') {
      if (!username) return json({ ok: false, error: 'unauthorized' }, 401);
      const body = await readBody(request);
      const gameId = String(body.gameId || '');
      const score = body.score;
      if (GAME_IDS.indexOf(gameId) < 0) return json({ ok: false, error: 'bad_game' }, 400);
      if (typeof score !== 'number' || !isFinite(score) || score < 0 || Math.floor(score) !== score) {
        return json({ ok: false, error: 'bad_score' }, 400);
      }
      const scores = await getScores(env, username);
      const best = Math.max(scores[gameId] || 0, score);
      scores[gameId] = best;
      await env.AUTH_KV.put('score:' + username, JSON.stringify(scores));
      return json({ ok: true, best: best });
    }
    return json({ ok: false, error: 'not_found' }, 404);
  },
};
