// 11/16: site ownership split from the shared upload code (per-site edit keys), legacy code sites
// handed over only by the teacher, teacher sign-in for /admin, and no public site list.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createApp } from '../src/server.js';
import { createStore } from '../src/store.js';
import { hashPassword, writeRecord } from '../src/admin-auth.js';
import { keyOwner } from '../src/site-keys.js';

const CODE = 'shared-code-1116';
const ADMIN_TOKEN = 'ops-admin-token-1116';
const PASSWORD = 'test-teacher-pass-1116';
const LEGACY = `code:${'ab'.repeat(32)}`;

async function fixture(t, { dataDir, password = PASSWORD, builderUrl, keep = false } = {}) {
  dataDir ??= await fs.mkdtemp(path.join(os.tmpdir(), 'ownership-'));
  if (password) await writeRecord(path.join(dataDir, '.admin-auth.json'), await hashPassword(password));
  const fetchImpl = async (url, init) => {
    if (!String(url).startsWith('https://auth.invalid')) return fetch(url, init);
    const token = init.headers.Authorization.slice(7);
    if (url.includes('v3_sessions')) return Response.json([{ student_id: token }]);
    if (url.includes('v3_students')) { const id = new URL(url).searchParams.get('id').slice(3); return Response.json([{ id, class_id: 'c', name: 's', team: 1 }]); }
    return Response.json({ id: token });
  };
  const app = await createApp({ dataDir, fetchImpl, config: { supabaseUrl: 'https://auth.invalid', anonKey: 'anon', adminToken: ADMIN_TOKEN, uploadCode: CODE, allowedOrigins: ['https://hy.alluser.kr'], build: { builderUrl } } });
  await new Promise(r => app.server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${app.server.address().port}`;
  t.after(async () => { app.server.closeAllConnections(); await new Promise(r => app.server.close(r)); if (!keep) await fs.rm(dataDir, { recursive: true, force: true }); });
  const call = (route, options = {}) => fetch(base + route, options);
  const form = (slug, text = '<h1>x</h1>') => { const body = new FormData(); body.append('slug', slug); body.append('files', new Blob([text]), 'index.html'); return body; };
  const codeUpload = (slug, key, text) => call('/_api/code-upload', { method: 'POST', headers: { 'X-Upload-Code': CODE, ...(key ? { 'X-Edit-Key': key } : {}) }, body: form(slug, text) });
  const bearerUpload = (slug, user, text) => call('/_api/upload', { method: 'POST', headers: { Authorization: `Bearer ${user}` }, body: form(slug, text) });
  const owners = async () => JSON.parse(await fs.readFile(path.join(dataDir, 'owners.json'), 'utf8'));
  async function login(password = PASSWORD, ip = '10.0.0.1') {
    const response = await call('/_api/admin/login', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Real-IP': ip }, body: JSON.stringify({ password }) });
    if (response.status !== 200) return { status: response.status, body: await response.json() };
    const cookie = response.headers.get('set-cookie');
    const { csrf } = await response.json();
    return { status: 200, cookie, csrf, headers: { Cookie: cookie.split(';')[0] }, mutate: { Cookie: cookie.split(';')[0], 'X-CSRF-Token': csrf } };
  }
  return { ...app, dataDir, base, call, codeUpload, bearerUpload, owners, login };
}

test('legacy code sites: nobody takes them with the shared code or an account; only a teacher-issued key opens them', async t => {
  const f = await fixture(t);
  await f.store.publish('옛코드', LEGACY, [{ name: 'index.html', data: Buffer.from('legacy page') }]);
  let response = await f.codeUpload('옛코드');
  assert.equal(response.status, 409); assert.equal((await response.json()).reason, 'legacy');
  response = await f.codeUpload('옛코드', 'aaaaa-bbbbb-ccccc-ddddd-eeeee');
  assert.equal(response.status, 409);
  assert.equal((await f.bearerUpload('옛코드', 'kim')).status, 409, 'classroom account bypass removed');
  const check = await (await f.call('/_api/code-check', { method: 'POST', headers: { 'X-Upload-Code': CODE, 'Content-Type': 'application/json' }, body: JSON.stringify({ slug: '옛코드' }) })).json();
  assert.deepEqual(check, { available: false, mine: false, reason: 'legacy' });
  assert.equal(await (await f.call(`/${encodeURIComponent('옛코드')}/`)).text(), 'legacy page');
  assert.equal((await f.owners())['옛코드'], LEGACY, 'owner untouched until a teacher acts');

  const admin = await f.login();
  const issued = await f.call(`/_api/admin/sites/${encodeURIComponent('옛코드')}/key`, { method: 'POST', headers: admin.mutate });
  assert.equal(issued.status, 200);
  const { editKey } = await issued.json();
  assert.equal((await f.codeUpload('옛코드', editKey, 'handed over')).status, 200);
  assert.match(await (await f.call(`/${encodeURIComponent('옛코드')}/`)).text(), /handed over/);
  // Re-issuing invalidates the previous key at once.
  const second = (await (await f.call(`/_api/admin/sites/${encodeURIComponent('옛코드')}/key`, { method: 'POST', headers: admin.mutate })).json()).editKey;
  assert.notEqual(second, editKey);
  assert.equal((await f.codeUpload('옛코드', editKey)).status, 409);
  assert.equal((await f.codeUpload('옛코드', second)).status, 200);
  // Account-owned sites keep their account owner: no key can be issued for them.
  assert.equal((await f.bearerUpload('acct-site', 'kim')).status, 200);
  const refused = await f.call('/_api/admin/sites/acct-site/key', { method: 'POST', headers: admin.mutate });
  assert.equal(refused.status, 409);
  assert.equal((await f.owners())['acct-site'], 'c:kim');
});

test('concurrent first uploads of one new address: exactly one owner, the loser gets no usable key', async t => {
  const f = await fixture(t);
  const results = await Promise.all(Array.from({ length: 8 }, (_, i) => f.codeUpload('경쟁', null, `<p>${i}</p>`)));
  const bodies = await Promise.all(results.map(r => r.json()));
  const winners = results.map((r, i) => [r.status, bodies[i]]).filter(([status]) => status === 200);
  assert.equal(winners.length, 1, JSON.stringify(results.map(r => r.status)));
  assert.ok(results.every(r => [200, 409].includes(r.status)));
  const key = winners[0][1].editKey;
  assert.ok(key);
  assert.ok(bodies.filter(b => b.editKey).length === 1, 'only the winner received a key');
  assert.equal((await f.owners())['경쟁'], keyOwner(key));
  // The same race with different names gives every uploader their own address and key.
  const many = await Promise.all(['가가', '나나', '다다'].map(slug => f.codeUpload(slug)));
  const keys = await Promise.all(many.map(async r => (await r.json()).editKey));
  assert.equal(new Set(keys).size, 3);
});

test('a build publishes only if its owner is still valid when it finishes', async t => {
  // Fake builder that waits until released, then returns a site.
  const http = await import('node:http');
  const { packBundle } = await import('../src/bundle.js');
  let release; let gate = new Promise(r => { release = r; });
  const builder = http.createServer(async (request, response) => {
    for await (const _ of request);
    response.writeHead(200, { 'Content-Type': 'application/x-ndjson' });
    response.write(JSON.stringify({ phase: 'building' }) + '\n');
    await gate;
    response.end(JSON.stringify({ done: true, ok: true, tail: [], output: packBundle([{ name: 'index.html', data: Buffer.from('<h1>built</h1>') }]).toString('base64') }) + '\n');
  });
  await new Promise(r => builder.listen(0, '127.0.0.1', r));
  t.after(() => { builder.closeAllConnections(); builder.close(); });
  const f = await fixture(t, { builderUrl: `http://127.0.0.1:${builder.address().port}` });
  const project = () => { const body = new FormData(); body.append('slug', 'buildsite'); body.append('files', new Blob([JSON.stringify({ scripts: { build: 'vite build' }, devDependencies: { vite: '6' } })]), 'app/package.json'); body.append('files', new Blob(['<div id=root></div>']), 'app/index.html'); return body; };
  const submit = key => f.call('/_api/code-upload', { method: 'POST', headers: { 'X-Upload-Code': CODE, ...(key ? { 'X-Edit-Key': key } : {}) }, body: project() });
  const wait = async (id, key, until = s => ['done', 'failed'].includes(s.status)) => { for (;;) { const s = await (await f.call(`/_api/builds/${id}`, { headers: { 'X-Edit-Key': key } })).json(); if (until(s)) return s; await new Promise(r => setTimeout(r, 20)); } };

  // 1) New address built while someone else takes it with a direct upload: the build must not publish.
  const first = await (await submit()).json();
  assert.equal(first.slug, 'buildsite'); assert.ok(first.editKey);
  await wait(first.build.id, first.editKey, s => s.status === 'installing' || s.status === 'building');
  const thief = await f.codeUpload('buildsite', null, 'direct');
  assert.equal(thief.status, 200);
  const thiefKey = (await thief.json()).editKey;
  release();
  const lost = await wait(first.build.id, first.editKey);
  assert.equal(lost.status, 'failed');
  assert.match(await (await f.call('/buildsite/')).text(), /direct/);
  assert.equal((await f.owners()).buildsite, keyOwner(thiefKey));

  // 2) Owner's rebuild while the teacher resets the key: the old-key build fails, the site is kept.
  gate = new Promise(r => { release = r; });
  const mine = await (await submit(thiefKey)).json();
  assert.equal(mine.editKey, undefined);
  await wait(mine.build.id, thiefKey, s => s.status !== 'queued');
  const admin = await f.login();
  assert.equal((await f.call('/_api/admin/sites/buildsite/key', { method: 'POST', headers: admin.mutate })).status, 200);
  release();
  const reset = await wait(mine.build.id, thiefKey);
  assert.equal(reset.status, 'failed');
  assert.match(await (await f.call('/buildsite/')).text(), /direct/);

  // 3) The store itself re-checks the owner at publish time (independent of the queue's generation guard).
  const store = await createStore(await fs.mkdtemp(path.join(os.tmpdir(), 'own-store-')));
  await store.publish('s1', { code: true, key: null, fresh: keyOwner('aaaaa-aaaaa-aaaaa-aaaaa-aaaaa') }, [{ name: 'index.html', data: Buffer.from('a') }]);
  await assert.rejects(store.publish('s1', { code: true, key: keyOwner('bbbbb-bbbbb-bbbbb-bbbbb-bbbbb'), fresh: keyOwner('ccccc-ccccc-ccccc-ccccc-ccccc') }, [{ name: 'index.html', data: Buffer.from('b') }]), e => e.status === 409 && e.reason === 'needs_key');
});

test('my sites: keys list only their own sites, server-checked; cross-origin and floods refused', async t => {
  const f = await fixture(t);
  const a = (await (await f.codeUpload('내사이트')).json()).editKey;
  const b = (await (await f.codeUpload('둘째')).json()).editKey;
  await f.codeUpload('남의사이트');
  const codeCheck = async (slug, key) => (await f.call('/_api/code-check', { method: 'POST', headers: { 'X-Upload-Code': CODE, 'Content-Type': 'application/json', ...(key ? { 'X-Edit-Key': key } : {}) }, body: JSON.stringify({ slug }) })).json();
  assert.deepEqual(await codeCheck('빈주소'), { available: true, mine: false, reason: null });
  assert.deepEqual(await codeCheck('빈주소', a), { available: true, mine: false, reason: null });
  assert.deepEqual(await codeCheck('내사이트', a), { available: true, mine: true, reason: null });
  assert.deepEqual(await codeCheck('내사이트'), { available: false, mine: false, reason: 'needs_key' });
  assert.deepEqual(await codeCheck('내사이트', b), { available: false, mine: false, reason: 'needs_key' });
  const ask = (keys, headers = {}) => f.call('/_api/my-sites', { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify({ keys }) });
  const result = await (await ask([b, 'zzzzz-zzzzz-zzzzz-zzzzz-zzzzz', a.toUpperCase(), 'not a key'])).json();
  assert.deepEqual(result.sites.map(s => [s.key, s.slug]), [[0, '둘째'], [2, '내사이트']]);
  assert.deepEqual(result.unknown, [1, 3]);
  assert.ok(!JSON.stringify(result).includes('남의사이트'));
  assert.deepEqual((await (await ask([])).json()), { sites: [], unknown: [] });
  assert.equal((await ask(Array(21).fill(a))).status, 400);
  assert.equal((await ask([a], { Origin: 'https://evil.example' })).status, 403);
  for (let i = 0; i < 30; i++) await ask([a], { 'X-Real-IP': '10.9.9.9' });
  const limited = await ask([a], { 'X-Real-IP': '10.9.9.9' });
  assert.equal(limited.status, 429); assert.ok(limited.headers.get('retry-after'));
  // No public listing anywhere.
  const home = await (await f.call('/')).text();
  for (const slug of ['내사이트', '둘째', '남의사이트']) assert.ok(!home.includes(slug));
  assert.equal((await f.call('/_api/sites')).status, 404);
  assert.equal((await f.call('/_api/admin/sites')).status, 401);
});

test('teacher sign-in: hashed password only, separate from code/token, cookie flags, CSRF, limits, logout', async t => {
  const f = await fixture(t);
  const stored = await fs.readFile(path.join(f.dataDir, '.admin-auth.json'), 'utf8');
  assert.ok(!stored.includes(PASSWORD)); assert.match(stored, /"kdf":"scrypt"/);
  assert.deepEqual(await (await f.call('/_api/admin/session')).json(), { loggedIn: false });
  for (const wrong of [CODE, ADMIN_TOKEN]) assert.equal((await f.login(wrong, '10.1.1.1')).status, 401, 'shared code / ADMIN_TOKEN are not the teacher password');
  assert.equal((await f.call('/_api/admin/sites', { headers: { 'X-Admin-Token': ADMIN_TOKEN } })).status, 401);
  for (let i = 0; i < 3; i++) assert.equal((await f.login('nope-nope-nope', '10.1.1.1')).status, 401);
  const locked = await f.login(PASSWORD, '10.1.1.1');
  assert.equal(locked.status, 429, 'five failures lock this address even for the right password');
  const admin = await f.login(PASSWORD, '10.2.2.2');
  assert.equal(admin.status, 200);
  assert.match(admin.cookie, /HttpOnly/); assert.match(admin.cookie, /Secure/); assert.match(admin.cookie, /SameSite=Strict/);
  assert.ok(!admin.cookie.includes(PASSWORD));
  const crossLogin = await f.call('/_api/admin/login', { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: 'https://evil.example', 'X-Real-IP': '10.3.3.3' }, body: JSON.stringify({ password: PASSWORD }) });
  assert.equal(crossLogin.status, 403);

  await f.codeUpload('목록1');
  await f.bearerUpload('목록2', 'kim');
  await f.store.publish('목록3', LEGACY, [{ name: 'index.html', data: Buffer.from('x') }]);
  const list = await (await f.call('/_api/admin/sites', { headers: admin.headers })).json();
  assert.deepEqual(Object.fromEntries(list.sites.map(s => [s.slug, s.owner])), { 목록1: 'key', 목록2: 'account', 목록3: 'legacy' });
  assert.ok(!JSON.stringify(list).match(/key:|code:|c:kim/), 'owner ids/hashes never leave the server');
  const session = await (await f.call('/_api/admin/session', { headers: admin.headers })).json();
  assert.equal(session.loggedIn, true); assert.equal(session.csrf, admin.csrf);

  // Mutations need the CSRF token and the same origin.
  const del = (headers) => f.call(`/_api/admin/sites/${encodeURIComponent('목록1')}`, { method: 'DELETE', headers });
  assert.equal((await del(admin.headers)).status, 403);
  assert.equal((await del({ ...admin.headers, 'X-CSRF-Token': 'wrong' })).status, 403);
  assert.equal((await del({ ...admin.mutate, Origin: 'https://evil.example' })).status, 403);
  assert.equal((await del(admin.mutate)).status, 204);
  assert.equal((await f.call(`/${encodeURIComponent('목록1')}/`)).status, 404);

  // Logout ends the session.
  assert.equal((await f.call('/_api/admin/logout', { method: 'POST', headers: admin.mutate })).status, 204);
  assert.equal((await f.call('/_api/admin/sites', { headers: admin.headers })).status, 401);
  // The page itself carries no data.
  const page = await f.call('/admin');
  if (page.status === 200) { const html = await page.text(); for (const slug of ['목록2', '목록3']) assert.ok(!html.includes(slug)); assert.match(page.headers.get('content-security-policy'), /default-src 'none'/); }
});

test('teacher password change: needs the current password, ends every session; operator reset file also ends sessions', async t => {
  const f = await fixture(t);
  const one = await f.login(PASSWORD, '10.4.0.1');
  const two = await f.login(PASSWORD, '10.4.0.2');
  const change = body => f.call('/_api/admin/password', { method: 'POST', headers: { ...one.mutate, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  assert.equal((await change({ current: 'wrong-password-xx', next: 'brand-new-pass-1116' })).status, 401);
  assert.equal((await change({ current: PASSWORD, next: 'short' })).status, 400);
  assert.equal((await f.call('/_api/admin/password', { method: 'POST', headers: { ...one.headers, 'Content-Type': 'application/json' }, body: JSON.stringify({ current: PASSWORD, next: 'brand-new-pass-1116' }) })).status, 403, 'CSRF');
  const changed = await change({ current: PASSWORD, next: 'brand-new-pass-1116' });
  assert.equal(changed.status, 204);
  for (const s of [one, two]) assert.equal((await f.call('/_api/admin/sites', { headers: s.headers })).status, 401, 'all sessions ended');
  assert.equal((await f.login(PASSWORD, '10.4.0.3')).status, 401);
  const fresh = await f.login('brand-new-pass-1116', '10.4.0.4');
  assert.equal(fresh.status, 200);
  assert.ok(!(await fs.readFile(path.join(f.dataDir, '.admin-auth.json'), 'utf8')).includes('brand-new-pass-1116'));
  // Operator reset on the NAS (new hash file) works without restart and signs everyone out.
  await new Promise(r => setTimeout(r, 20));
  await writeRecord(path.join(f.dataDir, '.admin-auth.json'), await hashPassword('operator-reset-pass'));
  assert.equal((await f.call('/_api/admin/sites', { headers: fresh.headers })).status, 401);
  assert.equal((await f.login('operator-reset-pass', '10.4.0.5')).status, 200);
});

test('no password file: teacher sign-in is unavailable (no default password), students unaffected', async t => {
  const f = await fixture(t, { password: null });
  assert.equal((await f.login(PASSWORD)).status, 503);
  assert.equal((await f.login('')).status, 503);
  assert.equal((await f.codeUpload('학생')).status, 200);
});

test('restart keeps edit keys, legacy owners and account owners exactly; teacher sessions do not survive', async t => {
  const dataDir = await fs.mkdtemp(path.join(os.tmpdir(), 'ownership-restart-'));
  t.after(() => fs.rm(dataDir, { recursive: true, force: true }));
  const f = await fixture(t, { dataDir, keep: true });
  const key = (await (await f.codeUpload('재시작')).json()).editKey;
  await f.bearerUpload('계정', 'lee');
  await f.store.publish('옛것', LEGACY, [{ name: 'index.html', data: Buffer.from('x') }]);
  const admin = await f.login();
  const before = await f.owners();
  f.server.closeAllConnections(); await new Promise(r => f.server.close(r));
  const g = await fixture(t, { dataDir, password: null, keep: true });
  assert.deepEqual(await g.owners(), before);
  assert.equal((await g.codeUpload('재시작', key)).status, 200);
  assert.equal((await g.codeUpload('옛것')).status, 409);
  assert.equal((await g.bearerUpload('계정', 'lee')).status, 200);
  assert.equal((await g.call('/_api/admin/sites', { headers: admin.headers })).status, 401);
});
