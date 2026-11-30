// Teacher (admin) sign-in for /admin. One password, separate from the student upload code and
// from ADMIN_TOKEN. Only a salted scrypt hash is stored, in data/.admin-auth.json (never served).
// Sessions are in memory: a restart or a password change signs everyone out.
import * as fs from 'node:fs/promises';
import path from 'node:path';
import { randomBytes, scrypt as scryptCb, timingSafeEqual, createHash } from 'node:crypto';
import { promisify } from 'node:util';
import { isIP } from 'node:net';
import { HttpError } from './validation.js';

const scrypt = promisify(scryptCb);
const PARAMS = { N: 32768, r: 8, p: 1 };
const KEYLEN = 32;
export const MIN_PASSWORD = 10;
export const SESSION_MS = 8 * 60 * 60_000;
export const COOKIE = 'ss_admin';

export async function hashPassword(password) {
  if (typeof password !== 'string' || [...password].length < MIN_PASSWORD || password.length > 200) throw new HttpError(400, `비밀번호는 ${MIN_PASSWORD}글자 이상으로 정해요.`);
  const salt = randomBytes(16);
  const hash = await scrypt(password, salt, KEYLEN, { ...PARAMS, maxmem: 64 * 1024 * 1024 });
  return { v: 1, kdf: 'scrypt', ...PARAMS, salt: salt.toString('base64'), hash: hash.toString('base64') };
}
async function verify(record, password) {
  if (typeof password !== 'string' || password.length > 200) return false;
  const expected = Buffer.from(record.hash, 'base64');
  const actual = await scrypt(password, Buffer.from(record.salt, 'base64'), expected.length, { N: record.N, r: record.r, p: record.p, maxmem: 64 * 1024 * 1024 });
  return timingSafeEqual(actual, expected);
}
function validRecord(value) {
  return value && value.v === 1 && value.kdf === 'scrypt' && [value.N, value.r, value.p].every(Number.isInteger) &&
    value.N >= 16384 && value.N <= 1048576 && typeof value.salt === 'string' && typeof value.hash === 'string';
}
export async function writeRecord(file, record) {
  const temporary = `${file}.${randomBytes(8).toString('hex')}.tmp`;
  try {
    const handle = await fs.open(temporary, 'wx', 0o600);
    try { await handle.writeFile(JSON.stringify(record) + '\n'); await handle.sync(); } finally { await handle.close(); }
    await fs.rename(temporary, file);
  } finally { await fs.rm(temporary, { force: true }); }
}
export function clientIp(request) {
  const peer = request.socket.remoteAddress || 'unknown', real = request.headers['x-real-ip'];
  const trusted = /^(::ffff:)?(127\.|192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.)/.test(peer) || peer === '::1';
  return trusted && typeof real === 'string' && isIP(real) ? real : peer;
}

export function createAdminAuth({ dataDir, now = Date.now }) {
  const file = path.join(path.resolve(dataDir), '.admin-auth.json');
  const sessions = new Map(); // sha256(sid) → { csrf, expires, stamp }
  const failures = new Map(); // ip → { at, count }
  let globalFail = { at: 0, count: 0 };
  let cache = { mtimeMs: -1, record: null, stamp: null };
  const sha = value => createHash('sha256').update(value).digest('hex');

  // Re-read when the file changes, so an operator reset on the NAS takes effect (and ends sessions) without a restart.
  async function current() {
    let stat;
    try { stat = await fs.stat(file); } catch (error) { if (error.code === 'ENOENT') return null; throw error; }
    if (stat.mtimeMs !== cache.mtimeMs) {
      let record = null;
      try { record = JSON.parse(await fs.readFile(file, 'utf8')); } catch {}
      cache = { mtimeMs: stat.mtimeMs, record: validRecord(record) ? record : null, stamp: validRecord(record) ? sha(record.hash) : null };
    }
    return cache.record ? cache : null;
  }
  function cookieSid(request) {
    for (const part of String(request.headers.cookie || '').split(';')) {
      const [name, ...rest] = part.trim().split('=');
      if (name === COOKIE) return rest.join('=');
    }
    return null;
  }
  function sweep(time) { for (const [key, s] of sessions) if (s.expires <= time) sessions.delete(key); }
  function sameOrigin(request) {
    const origin = request.headers.origin;
    if (request.headers['sec-fetch-site'] === 'cross-site') return false;
    return !origin || [`https://${request.headers.host}`, `http://${request.headers.host}`].includes(origin);
  }
  const cookie = (request, value, maxAge) => `${COOKIE}=${value}; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=${maxAge}`;

  /** Session for this request, or throws 401. Mutating calls also need same origin + X-CSRF-Token. */
  async function require(request, { mutate = false } = {}) {
    if (!sameOrigin(request)) throw new HttpError(403, '관리 화면에서 다시 시도해요.');
    const time = now(); sweep(time);
    const sid = cookieSid(request);
    const auth = await current();
    const session = sid && sessions.get(sha(sid));
    if (!auth || !session || session.stamp !== auth.stamp) throw new HttpError(401, '선생님 로그인이 필요해요.');
    if (mutate) {
      const supplied = String(request.headers['x-csrf-token'] || '');
      if (supplied.length !== session.csrf.length || !timingSafeEqual(Buffer.from(supplied), Buffer.from(session.csrf))) throw new HttpError(403, '화면을 새로 고친 뒤 다시 해요.');
    }
    return session;
  }

  return {
    file,
    async status(request) {
      try { const s = await require(request); return { loggedIn: true, csrf: s.csrf, expiresAt: new Date(s.expires).toISOString() }; }
      catch (error) { if (error instanceof HttpError && error.status === 401) return { loggedIn: false }; throw error; }
    },
    require,
    async login(request, response, password) {
      if (!sameOrigin(request)) throw new HttpError(403, '관리 화면에서 다시 시도해요.');
      const time = now(), ip = clientIp(request);
      for (const [key, value] of failures) if (time - value.at >= 15 * 60_000) failures.delete(key);
      if (time - globalFail.at >= 15 * 60_000) globalFail = { at: time, count: 0 };
      const record = failures.get(ip);
      if ((record?.count || 0) >= 5 || globalFail.count >= 50 || (!record && failures.size >= 10000)) {
        response.setHeader('Retry-After', '900');
        throw new HttpError(429, '비밀번호를 여러 번 틀렸어요. 15분 뒤 다시 해요.');
      }
      const auth = await current();
      if (!auth) throw new HttpError(503, '관리자 비밀번호가 아직 설정되지 않았어요. NAS 관리자에게 알려요.');
      if (!(await verify(auth.record, password))) {
        failures.set(ip, { at: record?.at ?? time, count: (record?.count || 0) + 1 });
        globalFail.count++;
        throw new HttpError(401, '비밀번호가 맞지 않아요.');
      }
      failures.delete(ip);
      sweep(time);
      if (sessions.size >= 100) sessions.delete(sessions.keys().next().value);
      const sid = randomBytes(32).toString('base64url');
      const session = { csrf: randomBytes(24).toString('base64url'), expires: time + SESSION_MS, stamp: auth.stamp };
      sessions.set(sha(sid), session);
      response.setHeader('Set-Cookie', cookie(request, sid, SESSION_MS / 1000));
      return { csrf: session.csrf, expiresAt: new Date(session.expires).toISOString() };
    },
    async logout(request, response) {
      await require(request, { mutate: true });
      sessions.delete(sha(cookieSid(request)));
      response.setHeader('Set-Cookie', cookie(request, '', 0));
    },
    async changePassword(request, response, currentPassword, next) {
      await require(request, { mutate: true });
      const auth = await current();
      if (!(await verify(auth.record, currentPassword))) throw new HttpError(401, '지금 비밀번호가 맞지 않아요.');
      if (next === currentPassword) throw new HttpError(400, '지금과 다른 비밀번호로 정해요.');
      await writeRecord(file, await hashPassword(next));
      sessions.clear(); // every session, including this one
      cache.mtimeMs = -1;
      response.setHeader('Set-Cookie', cookie(request, '', 0));
    },
    get sessionCount() { return sessions.size; },
  };
}
