// Parami Online Game auth worker — self-test (Node, no network).
// Runs the real worker.js fetch handler against a mock KV namespace.
// Usage: node test-worker.mjs   (exit 0 only if ALL checks pass)
import worker from './worker.js';

let passed = 0;
const failed = [];
function check(name, cond, detail) {
  if (cond) { passed++; console.log('PASS  ' + name); }
  else { failed.push(name); console.log('FAIL  ' + name + (detail ? '  -- ' + detail : '')); }
}

// Mock KV: Map + expirationTtl support (seconds from now).
class MockKV {
  constructor() { this.store = new Map(); }
  async get(k) {
    const e = this.store.get(k);
    if (!e) return null;
    if (e.expiresAt && Date.now() > e.expiresAt) { this.store.delete(k); return null; }
    return e.value;
  }
  async put(k, v, opts) {
    const ttl = opts && opts.expirationTtl ? opts.expirationTtl * 1000 : 0;
    this.store.set(k, { value: v, expiresAt: ttl ? Date.now() + ttl : 0 });
  }
  async delete(k) { this.store.delete(k); }
}
const env = { AUTH_KV: new MockKV() };

async function call(method, path, body, token) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers['Authorization'] = 'Bearer ' + token;
  const req = new Request('https://auth.test' + path, {
    method: method,
    headers: headers,
    body: body ? JSON.stringify(body) : undefined,
  });
  const res = await worker.fetch(req, env, {});
  let j = null;
  try { j = await res.json(); } catch (e) { j = null; }
  return { status: res.status, json: j };
}

const PW = 'secret123';

// 1. health
let r = await call('GET', '/', null, null);
check('health returns service name', r.status === 200 && r.json && r.json.service === 'parami-games-auth', JSON.stringify(r.json));

// 2. register
r = await call('POST', '/register', { username: 'wailin', password: PW }, null);
check('register new user -> 201 ok', r.status === 201 && r.json && r.json.ok === true, r.status + ' ' + JSON.stringify(r.json));

// 3. duplicate username
r = await call('POST', '/register', { username: 'wailin', password: PW }, null);
check('register duplicate username -> 409', r.status === 409 && r.json && r.json.error === 'username_taken', r.status + ' ' + JSON.stringify(r.json));

// 4. short password
r = await call('POST', '/register', { username: 'koo', password: 'abc12' }, null);
check('register password <6 chars -> 400', r.status === 400 && r.json && r.json.error === 'bad_password', r.status + ' ' + JSON.stringify(r.json));

// 5. bad username
r = await call('POST', '/register', { username: 'a!', password: PW }, null);
check('register bad username -> 400', r.status === 400 && r.json && r.json.error === 'bad_username', r.status + ' ' + JSON.stringify(r.json));
r = await call('POST', '/register', { username: 'ab', password: PW }, null);
check('register username <3 chars -> 400', r.status === 400, r.status + ' ' + JSON.stringify(r.json));

// 6. login wrong password
r = await call('POST', '/login', { username: 'wailin', password: 'wrongpass' }, null);
check('login wrong password -> 401', r.status === 401 && r.json && r.json.error === 'wrong_password', r.status + ' ' + JSON.stringify(r.json));

// 7. login unknown user
r = await call('POST', '/login', { username: 'nobody', password: PW }, null);
check('login unknown user -> 401', r.status === 401 && r.json && r.json.error === 'user_not_found', r.status + ' ' + JSON.stringify(r.json));

// 8. login correct
r = await call('POST', '/login', { username: 'wailin', password: PW }, null);
const token1 = r.json && r.json.token;
check('login correct -> 200 + token', r.status === 200 && typeof token1 === 'string' && /^[0-9a-f]{64}$/.test(token1), r.status + ' ' + JSON.stringify(r.json));
check('session expires ~30 days ahead', r.json && r.json.expiresAt && (r.json.expiresAt - Date.now()) > 29 * 86400 * 1000 && (r.json.expiresAt - Date.now()) <= 30 * 86400 * 1000, String(r.json && r.json.expiresAt));

// 9. tokens are random
r = await call('POST', '/login', { username: 'wailin', password: PW }, null);
const token2 = r.json && r.json.token;
check('two logins give different tokens', token1 && token2 && token1 !== token2, '');

// 10. /me
r = await call('GET', '/me', null, token1);
check('/me with token -> username', r.status === 200 && r.json && r.json.username === 'wailin', r.status + ' ' + JSON.stringify(r.json));
r = await call('GET', '/me', null, null);
check('/me without token -> 401', r.status === 401, r.status + ' ' + JSON.stringify(r.json));

// 11. no plaintext password stored
const storedUser = await env.AUTH_KV.get('user:wailin');
check('stored user record has salt+hash, no plaintext password',
  storedUser && storedUser.indexOf(PW) < 0 && storedUser.indexOf('salt') >= 0 && storedUser.indexOf('hash') >= 0,
  storedUser ? storedUser.slice(0, 80) : 'missing');

// 12. favorites
r = await call('GET', '/favorites', null, token1);
check('favorites start empty', r.status === 200 && r.json && Array.isArray(r.json.favorites) && r.json.favorites.length === 0, JSON.stringify(r.json));
r = await call('POST', '/favorites', { gameId: 'racer', fav: true }, token1);
check('favorite a game -> stored', r.status === 200 && r.json && r.json.favorites.indexOf('racer') >= 0, JSON.stringify(r.json));
r = await call('GET', '/favorites', null, token1);
check('favorites GET shows the game', r.status === 200 && r.json && r.json.favorites.indexOf('racer') >= 0, JSON.stringify(r.json));
r = await call('POST', '/favorites', { gameId: 'racer', fav: false }, token1);
check('unfavorite removes it', r.status === 200 && r.json && r.json.favorites.indexOf('racer') < 0, JSON.stringify(r.json));
r = await call('POST', '/favorites', { gameId: 'notagame', fav: true }, token1);
check('favorite unknown game -> 400', r.status === 400, r.status + ' ' + JSON.stringify(r.json));
r = await call('GET', '/favorites', null, null);
check('favorites without token -> 401', r.status === 401, r.status + ' ' + JSON.stringify(r.json));

// 13. scores (max kept)
r = await call('POST', '/score', { gameId: 'racer', score: 100 }, token1);
check('score submit -> best 100', r.status === 200 && r.json && r.json.best === 100, JSON.stringify(r.json));
r = await call('POST', '/score', { gameId: 'racer', score: 50 }, token1);
check('lower score keeps max 100', r.status === 200 && r.json && r.json.best === 100, JSON.stringify(r.json));
r = await call('POST', '/score', { gameId: 'racer', score: 150 }, token1);
check('higher score updates best to 150', r.status === 200 && r.json && r.json.best === 150, JSON.stringify(r.json));
r = await call('GET', '/scores', null, token1);
check('scores GET shows best', r.status === 200 && r.json && r.json.scores && r.json.scores.racer === 150, JSON.stringify(r.json));
r = await call('POST', '/score', { gameId: 'racer', score: -5 }, token1);
check('negative score -> 400', r.status === 400, r.status + ' ' + JSON.stringify(r.json));
r = await call('POST', '/score', { gameId: 'notagame', score: 10 }, token1);
check('score unknown game -> 400', r.status === 400, r.status + ' ' + JSON.stringify(r.json));

// 14. logout invalidates the token
r = await call('POST', '/logout', {}, token1);
check('logout -> ok', r.status === 200 && r.json && r.json.ok === true, JSON.stringify(r.json));
r = await call('GET', '/me', null, token1);
check('/me after logout -> 401', r.status === 401, r.status + ' ' + JSON.stringify(r.json));

// 15. unknown route
r = await call('GET', '/nope', null, null);
check('unknown route -> 404', r.status === 404, r.status + ' ' + JSON.stringify(r.json));

console.log('');
console.log('PASSED ' + passed + ' / FAILED ' + failed.length);
if (failed.length) { console.log('FAILED CHECKS: ' + failed.join(', ')); process.exit(1); }
console.log('WORKER TESTS ALL GREEN');
