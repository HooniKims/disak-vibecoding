import test from 'node:test';
import assert from 'node:assert/strict';
import * as fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import { zipSync, strToU8 } from 'fflate';
import { createApp, loadConfig } from '../src/server.js';
import { createUploadQueue } from '../src/upload-queue.js';
import { MAX_BYTES } from '../src/validation.js';

const repairedPage = body => `<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"></head><body>${body}</body></html>`;
const config = {
  supabaseUrl: 'https://auth.invalid', anonKey: 'test-anon-key', adminToken: 'test-admin-token',
  allowedOrigins: ['https://hy.alluser.kr', 'http://localhost:5173'],
};
async function fixture(t, options = {}) {
  const dataDir = await fs.mkdtemp(path.join(os.tmpdir(), 'student-sites-test-'));
  const authCalls = [];
  const fetchImpl = async (url, init) => {
    authCalls.push({ url, init });
    const token = init.headers.Authorization.slice(7);
    if (url.includes('/rest/v1/v3_sessions?')) return Response.json([{ student_id: token }]);
    if (url.includes('/rest/v1/v3_students?')) { const id=new URL(url).searchParams.get('id').slice(3); return Response.json([{id, class_id:'test-class', name:'가상 학생', team:id==='b'?2:1}]); }
    if (token === 'offline') throw new Error('private upstream details');
    if (token === 'upstream-error') return new Response('private error', { status: 500 });
    if (token === 'malformed') return new Response('not json');
    if (token === 'no-user') return Response.json({});
    return token === 'expired' ? new Response('', { status: 401 }) : Response.json({ id: token });
  };
  const app = await createApp({ dataDir, config, fetchImpl, ...options });
  await new Promise(resolve => app.server.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${app.server.address().port}`;
  t.after(async () => {
    app.server.closeAllConnections();
    await new Promise(resolve => app.server.close(resolve));
    await fs.rm(dataDir, { recursive: true, force: true });
  });
  const call = (route, options) => fetch(base + route, options);
  const upload = (slug = 'alice', files = { 'index.html': '<h1>hello</h1>' }, user = 'user-a', extra = {}) => {
    const body = new FormData();
    body.append('slug', slug);
    for (const [name, content] of Object.entries(files)) body.append('files', new Blob([content]), name);
    return call('/_api/upload', { method: 'POST', headers: { Authorization: `Bearer ${user}`, ...extra }, body });
  };
  return { ...app, dataDir, base, call, upload, authCalls };
}
async function expectError(response, status) {
  assert.equal(response.status, status);
  assert.match(response.headers.get('content-type'), /application\/json/);
  assert.equal(response.headers.get('cache-control'), 'no-store');
  const body = await response.json();
  // 11/16: code-upload conflicts also say why (needs_key | legacy | account) so the page can guide the student.
  assert.deepEqual(Object.keys(body), 'reason' in body ? ['error', 'reason'] : ['error']);
  if ('reason' in body) assert.ok(['needs_key', 'legacy', 'account'].includes(body.reason));
  assert.equal(typeof body.error, 'string');
  assert.match(body.error, /[가-힣]/);
  assert.doesNotMatch(body.error, /private|test-admin-token|test-anon-key|stack|ENOENT/);
  return body;
}

test('configuration requires secrets, HTTPS auth URL and exact CORS origins without exposing values', () => {
  assert.throws(() => loadConfig({}));
  const env = { SUPABASE_URL: 'https://auth.invalid', SUPABASE_ANON_KEY: 'dummy-key', ADMIN_TOKEN: 'dummy-token' };
  assert.deepEqual(loadConfig(env).allowedOrigins, config.allowedOrigins);
  for (const patch of [{ SUPABASE_URL: 'http://auth.invalid' }, { SUPABASE_URL: 'https://auth.invalid/path' }, { ALLOWED_ORIGINS: '*' }, { ALLOWED_ORIGINS: 'https://example.com/' }, { ADMIN_TOKEN: 'replace-me' }]) assert.throws(() => loadConfig({ ...env, ...patch }));
});
test('exact API contract: me null, check boolean, upload URL and persisted owner', async t => {
  const { call, upload, dataDir, authCalls } = await fixture(t);
  assert.equal(await (await call('/_api/me', { headers: { Authorization: 'Bearer user-a' } })).json(), null);
  assert.deepEqual(await (await call('/_api/check?slug=alice')).json(), { available: true });
  const response = await upload();
  assert.equal(response.status, 200);
  assert.equal((await response.json()).url, 'https://alluser.kr/alice/');
  assert.deepEqual(await (await call('/_api/me', { headers: { Authorization: 'Bearer user-a' } })).json(), { slug: 'alice', url: 'https://alluser.kr/alice/' });
  assert.deepEqual(await (await call('/_api/check?slug=alice')).json(), { available: false });
  assert.deepEqual(JSON.parse(await fs.readFile(path.join(dataDir, 'owners.json'), 'utf8')), { alice: 'test-class:user-a' });
  for (const { url, init } of authCalls) {
    assert.ok(url === 'https://auth.invalid/auth/v1/user' || url.startsWith('https://auth.invalid/rest/v1/v3_'));
    assert.equal(init.headers.apikey, config.anonKey);
    assert.equal(init.headers.Authorization, 'Bearer user-a');
    assert.equal(init.redirect, 'error');
    assert.ok(init.signal instanceof AbortSignal);
  }
});
test('authentication failures and upstream problems use only agreed JSON errors', async t => {
  const { call } = await fixture(t);
  await expectError(await call('/_api/me'), 401);
  for (const [token, status] of [['expired', 401], ['offline', 503], ['upstream-error', 503], ['malformed', 503], ['no-user', 401]]) {
    await expectError(await call('/_api/me', { headers: { Authorization: `Bearer ${token}` } }), status);
  }
  await expectError(await call('/_api/upload', { method: 'POST' }), 401);
  await expectError(await call('/_api/check?slug=admin'), 400);
  await expectError(await call('/_api/check'), 400);
  await expectError(await call('/_api/upload'), 405);
  await expectError(await call('/_api/missing'), 404);
});
test('same-team replacement, one new slug per user and reupload removing old content', async t => {
  const { upload, call, dataDir } = await fixture(t);
  assert.equal((await upload('alice', { 'index.html': 'old', 'old.txt': 'old asset' })).status, 200);
  assert.equal((await upload('alice', { 'index.html': 'teammate' }, 'user-b')).status, 200);
  assert.equal(await (await call('/alice/')).text(), repairedPage('teammate'));
  assert.deepEqual(JSON.parse(await fs.readFile(path.join(dataDir, 'owners.json'), 'utf8')), {alice:'test-class:user-a'});
  await expectError(await upload('second-site', { 'index.html': 'second' }), 409);
  assert.equal((await upload('alice', { 'index.html': 'new' })).status, 200);
  assert.equal(await (await call('/alice/')).text(), repairedPage('new'));
  assert.equal((await call('/alice/old.txt')).status, 404);
  assert.equal((await fs.readdir(path.join(dataDir, '.releases'))).length, 1);
  assert.deepEqual(await fs.readdir(path.join(dataDir, '.staging')), []);
});
test('concurrent different-team claims allow only one owner, but concurrent new names allow one slug per user', async t => {
  const { upload, call } = await fixture(t);
  const results = await Promise.all([upload('shared', { 'index.html': 'A' }, 'a'), upload('shared', { 'index.html': 'B' }, 'b')]);
  assert.deepEqual(results.map(r => r.status).sort(), [200, 409]);
  const singleUser = await Promise.all([upload('first-site', { 'index.html': 'x' }, 'c'), upload('second-site', { 'index.html': 'x' }, 'c')]);
  assert.deepEqual(singleUser.map(r => r.status).sort(), [200, 409]);
  assert.equal((await call('/shared/')).status, 200);
});
test('failed uploads never claim a slug or replace the previously published site', async t => {
  const { upload, call, dataDir } = await fixture(t);
  await expectError(await upload('fresh', { 'bad.php': 'x' }), 400);
  assert.deepEqual(await (await call('/_api/check?slug=fresh')).json(), { available: true });
  await upload('alice', { 'index.html': 'old' });
  for (const files of [{ 'bad.php': 'x' }, { 'a.bin': 'x' }, { '../index.html': 'attack' }, { 'site/../index.html': 'attack' }]) {
    await expectError(await upload('alice', files), 400);
    assert.equal(await (await call('/alice/')).text(), repairedPage('old'));
  }
  assert.deepEqual(await fs.readdir(path.join(dataDir, '.staging')), []);
});
test('folder uploads preserve nested and Korean filenames; ZIP wrapper works', async t => {
  const { upload, call } = await fixture(t);
  assert.equal((await upload('alice', { 'site/index.html': 'folder', 'site/그림/사진.png': 'picture', 'site/css/main.css': 'body{}' })).status, 200);
  assert.equal(await (await call('/alice/%EA%B7%B8%EB%A6%BC/%EC%82%AC%EC%A7%84.png')).text(), 'picture');
  assert.equal(await (await call('/alice/css/main.css')).text(), 'body{}');
  const archive = zipSync({ 'wrapped/index.html': strToU8('zip'), 'wrapped/app.js': strToU8('let a = 1;') });
  assert.equal((await upload('alice', { 'site.zip': archive })).status, 200);
  assert.equal(await (await call('/alice/')).text(), repairedPage('zip'));
  // A zip may come with loose files; a zip made on macOS or Windows needs no clean-up.
  const mixed = await upload('alice', { 'site.zip': zipSync({ '__MACOSX/._index.html': strToU8('junk'), 'img/a.png': strToU8('png') }), 'game.html': 'mixed', 'notes.docx': 'x' });
  assert.deepEqual(await mixed.json(), { url: 'https://alluser.kr/alice/', slug: 'alice', files: 3, entry: 'game.html', skipped: ['notes.docx'], fixed: ['화면에 필요한 기본 틀과 글자·화면 크기 설정을 추가했어요.'], missing: [] });
  assert.equal(await (await call('/alice/')).text(), repairedPage('mixed'));
  assert.equal(await (await call('/alice/game.html')).text(), repairedPage('mixed'));
  assert.equal(await (await call('/alice/img/a.png')).text(), 'png');
});
test('multipart boundary limits accept exactly 300 files and exactly 20 MiB', async t => {
  const { upload } = await fixture(t);
  const files = { 'index.html': '', ...Object.fromEntries(Array.from({ length: 299 }, (_, i) => [`${i}.txt`, ''])) };
  assert.equal((await upload('alice', files)).status, 200);
  await expectError(await upload('alice', { ...files, 'more.txt': '' }), 413);
  assert.equal((await upload('alice', { 'index.html': Buffer.from(completePage('a'.repeat(MAX_BYTES - Buffer.byteLength(completePage(''))))) })).status, 200);
  await expectError(await upload('alice', { 'index.html': Buffer.alloc(MAX_BYTES + 1, 97) }), 413);
});
test('malformed multipart, repeated slug and bad paths return JSON without crashing', async t => {
  const { call, upload } = await fixture(t);
  await expectError(await call('/_api/upload', { method: 'POST', headers: { Authorization: 'Bearer a' }, body: 'not multipart' }), 400);
  const repeated = new FormData();
  repeated.append('slug', 'alice'); repeated.append('slug', 'bob'); repeated.append('files', new Blob(['x']), 'index.html');
  await expectError(await call('/_api/upload', { method: 'POST', headers: { Authorization: 'Bearer a' }, body: repeated }), 413);
  await expectError(await call('/_api/upload', { method: 'POST', headers: { Authorization: 'Bearer a', 'Content-Type': 'multipart/form-data; boundary=unfinished' }, body: '--unfinished\r\n' }), 400);
  await expectError(await upload('alice', { 'site\\..\\index.html': 'x' }), 400);
  assert.equal((await call('/')).status, 200);
});
test('static MIME, redirect, short cache, no cookies, nested index, no listing and Korean 404', async t => {
  const { upload, call } = await fixture(t);
  await upload('alice', { 'index.html': 'home', 'app.js': 'const x=1;', 'style.css': 'body{}', 'data.json': '{}', 'sound.mp3': 'sound', 'nested/index.html': 'nested', 'only/file.txt': 'x' });
  const redirect = await call('/alice?preview=1', { redirect: 'manual' });
  assert.equal(redirect.status, 308);
  assert.equal(redirect.headers.get('location'), '/alice/?preview=1');
  for (const [route, mime] of [['/alice/', 'text/html'], ['/alice/app.js', 'text/javascript'], ['/alice/style.css', 'text/css'], ['/alice/data.json', 'application/json'], ['/alice/sound.mp3', 'audio/mpeg']]) {
    const response = await call(route);
    assert.equal(response.status, 200);
    assert.ok(response.headers.get('content-type').startsWith(mime));
    assert.equal(response.headers.get('cache-control'), 'no-cache');
    assert.equal(response.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(response.headers.get('set-cookie'), null);
    await response.arrayBuffer();
  }
  assert.equal(await (await call('/alice/nested/')).text(), repairedPage('nested'));
  assert.equal((await call('/alice/', { method: 'HEAD' })).headers.get('content-length'), String(Buffer.byteLength(repairedPage('home').replace('</head>', '<link rel="stylesheet" href="style.css"></head>').replace('</body>', '<script src="app.js"></script></body>'))));
  for (const route of ['/missing/', '/missing', '/alice/absent.html', '/alice/only/', '/alice/only', '/alice/.env', '/data/owners.json', '/.releases/']) {
    const response = await call(route);
    assert.equal(response.status, 404);
    assert.match(await response.text(), /페이지를 찾지 못했어요/);
  }
});
test('raw and encoded traversal requests cannot escape site files', async t => {
  const { upload, base, dataDir, call } = await fixture(t);
  await upload();
  for (const route of ['/alice/../owners.json', '/alice/%2e%2e%2fowners.json', '/alice/%2Fetc/passwd', '/alice/%5c..%5cowners.json', '/alice/%00.html', '/alice/%zz']) {
    const status = await new Promise((resolve, reject) => {
      http.get(base + '/', { path: route }, response => { response.resume(); resolve(response.statusCode); }).on('error', reject);
    });
    assert.equal(status, 404, route);
  }
  const target = await fs.readlink(path.join(dataDir, 'sites/alice'));
  await fs.symlink(path.join(dataDir, 'owners.json'), path.resolve(dataDir, 'sites', target, 'leak.json'));
  assert.equal((await call('/alice/leak.json')).status, 404);
});
test('media range and HEAD serve byte counts, invalid ranges fail', async t => {
  const { upload, call } = await fixture(t);
  await upload('alice', { 'index.html': 'x', 'clip.mp4': '0123456789' });
  const response = await call('/alice/clip.mp4', { headers: { Range: 'bytes=2-5' } });
  assert.equal(response.status, 206);
  assert.equal(response.headers.get('content-range'), 'bytes 2-5/10');
  assert.equal(await response.text(), '2345');
  assert.equal(await (await call('/alice/clip.mp4', { headers: { Range: 'bytes=-3' } })).text(), '789');
  assert.equal((await call('/alice/clip.mp4', { headers: { Range: 'bytes=99-' } })).status, 416);
});
test('11/16: home page is an upload guide and never lists published sites', async t => {
  const { upload, call } = await fixture(t);
  await upload();
  const response = await call('/');
  assert.equal(response.status, 200);
  const body = await response.text();
  assert.doesNotMatch(body, /alice/);
  assert.match(body, /\/upload/);
  assert.doesNotMatch(body, /user-a|test-anon-key|test-admin-token/);
  assert.equal((await call('/alice/')).status, 200, 'the site itself stays public');
  assert.match(response.headers.get('content-security-policy'), /default-src 'none'/);
});
test('CORS exact allowlist only on upload/me/check including errors and OPTIONS', async t => {
  const { call, upload } = await fixture(t);
  const origin = 'https://hy.alluser.kr';
  const preflight = await call('/_api/upload', { method: 'OPTIONS', headers: { Origin: origin, 'Access-Control-Request-Method': 'POST', 'Access-Control-Request-Headers': 'authorization,content-type' } });
  assert.equal(preflight.status, 204);
  assert.equal(preflight.headers.get('access-control-allow-origin'), origin);
  assert.equal(preflight.headers.get('access-control-allow-credentials'), null);
  assert.equal(preflight.headers.get('access-control-allow-methods'), 'POST');
  const denied = await call('/_api/check?slug=alice', { headers: { Origin: 'https://hy.alluser.kr.evil.invalid' } });
  await expectError(denied, 403);
  assert.equal(denied.headers.get('access-control-allow-origin'), null);
  await expectError(await call('/_api/upload', { method: 'OPTIONS', headers: { Origin: origin, 'Access-Control-Request-Method': 'DELETE' } }), 403);
  const invalid = await call('/_api/me', { headers: { Origin: origin } });
  await expectError(invalid, 401);
  assert.equal(invalid.headers.get('access-control-allow-origin'), origin);
  assert.equal((await upload('alice', { 'index.html': 'hi' }, 'user-a', { Origin: origin })).headers.get('access-control-allow-origin'), origin);
  for (const route of ['/', '/alice/', '/_api/sites/alice']) {
    const response = await call(route, { headers: { Origin: origin } });
    assert.equal(response.headers.get('access-control-allow-origin'), null);
  }
});
test('per-user rate limit is ten upload attempts per minute, then resets', async t => {
  let time = 0;
  const { upload } = await fixture(t, { now: () => time });
  for (let i = 0; i < 10; i++) assert.equal((await upload('alice', { 'wrong.bin': 'x' })).status, 400);
  const limited = await upload();
  await expectError(limited, 429);
  assert.equal(limited.headers.get('retry-after'), '60');
  assert.equal((await upload('bob', { 'index.html': 'b' }, 'user-b')).status, 200);
  time = 60_000;
  assert.equal((await upload()).status, 200);
});
test('admin deletion requires header, releases ownership and does not enable CORS', async t => {
  const { upload, call, dataDir } = await fixture(t);
  await upload();
  await expectError(await call('/_api/sites/alice', { method: 'DELETE' }), 401);
  await expectError(await call('/_api/sites/alice', { method: 'DELETE', headers: { 'x-admin-token': 'wrong' } }), 401);
  assert.equal((await call('/alice/')).status, 200);
  const response = await call('/_api/sites/alice', { method: 'DELETE', headers: { 'x-admin-token': config.adminToken, Origin: config.allowedOrigins[0] } });
  assert.equal(response.status, 204);
  assert.equal(await response.text(), '');
  assert.equal(response.headers.get('access-control-allow-origin'), null);
  assert.equal((await call('/alice/')).status, 404);
  assert.equal(await (await call('/_api/me', { headers: { Authorization: 'Bearer user-a' } })).json(), null);
  assert.deepEqual(await (await call('/_api/check?slug=alice')).json(), { available: true });
  assert.deepEqual(await fs.readdir(path.join(dataDir, '.releases')), []);
  await expectError(await call('/_api/sites/alice', { method: 'DELETE', headers: { 'x-admin-token': config.adminToken } }), 404);
  assert.equal((await upload('alice', { 'index.html': 'new owner' }, 'user-b')).status, 200);
});

test('aborted queued HTTP request is removed; three active uploads release their slots on disconnect', async t => {
  const uploadQueue = createUploadQueue();
  const { base, upload, call } = await fixture(t, { uploadQueue });
  function holdUpload(user, slug) {
    return new Promise((resolve, reject) => {
      const request = http.request(`${base}/_api/upload`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${user}`, 'Content-Type': 'multipart/form-data; boundary=held', Expect: '100-continue' },
      });
      request.once('error', error => { if (error.code !== 'ECONNRESET') reject(error); });
      request.once('continue', () => {
        request.write(`--held\r\nContent-Disposition: form-data; name="slug"\r\n\r\n${slug}\r\n--held\r\nContent-Disposition: form-data; name="files"; filename="index.html"\r\nContent-Type: text/html\r\n\r\nuncompleted`);
        resolve(request);
      });
      request.flushHeaders();
    });
  }
  const held = [];
  t.after(() => { for (const request of held) request.destroy(); });
  for (let i = 0; i < 4; i++) held.push(await holdUpload(`holding-${i}`, `pending-${i}`));
  await waitFor(() => uploadQueue.stats.waiting === 1);
  assert.equal(uploadQueue.stats.active, 3);
  held[3].destroy();
  await waitFor(() => uploadQueue.stats.waiting === 0);
  assert.equal(uploadQueue.stats.active, 3);
  for (const request of held) request.destroy();
  await waitFor(() => uploadQueue.stats.active === 0);
  assert.deepEqual(await (await call('/_api/check?slug=pending-a')).json(), { available: true });
  assert.equal((await upload()).status, 200);
});

async function waitFor(predicate) {
  const deadline = Date.now() + 5000;
  while (!predicate()) {
    assert.ok(Date.now() < deadline, 'condition did not become true');
    await new Promise(resolve => setTimeout(resolve, 5));
  }
}

test('thirty simultaneous uploads all return 200 through the FIFO queue with mock Supabase', async t => {
  const uploadQueue = createUploadQueue();
  const { upload, store } = await fixture(t, { uploadQueue });
  const held = await Promise.all(Array.from({ length: 3 }, () => uploadQueue.acquire(new AbortController().signal)));
  t.after(() => held.forEach(release => release()));
  const requests = Array.from({ length: 30 }, (_, i) => upload(`학생${i}`, { 'index.html': `student ${i}`, 'asset.txt': 'x'.repeat(256 * 1024) }, `user-${i}`));
  const completed = Promise.all(requests);
  await waitFor(() => uploadQueue.stats.waiting === 30);
  held.forEach(release => release());
  const responses = await completed;
  assert.deepEqual(responses.map(response => response.status), Array(30).fill(200));
  for (let i = 0; i < responses.length; i++) assert.equal((await responses[i].json()).url, `https://alluser.kr/학생${i}/`);
  assert.equal((await store.list()).length, 30);
  assert.deepEqual(uploadQueue.stats, { active: 0, waiting: 0 });
});

test('queue timeout returns 503, Retry-After and Connection close while a Node client is still sending', async t => {
  const uploadQueue = createUploadQueue({ waitTimeoutMs: 50 });
  const { base, upload } = await fixture(t, { uploadQueue });
  const held = await Promise.all(Array.from({ length: 3 }, () => uploadQueue.acquire(new AbortController().signal)));
  t.after(() => held.forEach(release => release()));
  const result = await partialUpload(base, { Authorization: 'Bearer queued-user', Origin: config.allowedOrigins[0] });
  assert.equal(result.status, 503);
  assert.equal(result.headers.connection, 'close');
  assert.equal(result.headers['retry-after'], '3');
  assert.equal(result.headers['access-control-expose-headers'], 'Retry-After');
  assert.deepEqual(Object.keys(JSON.parse(result.body)), ['error']);
  assert.equal(uploadQueue.stats.waiting, 0);
  held.forEach(release => release());
  assert.equal((await upload()).status, 200);
});

test('disconnect after the client has sent its entire body also removes the queued response', async t => {
  const uploadQueue = createUploadQueue();
  const { call } = await fixture(t, { uploadQueue });
  const held = await Promise.all(Array.from({ length: 3 }, () => uploadQueue.acquire(new AbortController().signal)));
  t.after(() => held.forEach(release => release()));
  const body = new FormData();
  body.append('slug', 'cancelled');
  body.append('files', new Blob(['complete body']), 'index.html');
  const controller = new AbortController();
  const cancelled = assert.rejects(call('/_api/upload', { method: 'POST', headers: { Authorization: 'Bearer cancelled-user' }, body, signal: controller.signal }), { name: 'AbortError' });
  await waitFor(() => uploadQueue.stats.waiting === 1);
  controller.abort();
  await cancelled;
  await waitFor(() => uploadQueue.stats.waiting === 0);
  assert.equal(uploadQueue.stats.active, 3);
});

function partialUpload(base, headers = {}) {
  return new Promise((resolve, reject) => {
    const request = http.request(`${base}/_api/upload`, { method: 'POST', headers: {
      'Content-Type': 'multipart/form-data; boundary=partial', ...headers,
    } });
    const timer = setTimeout(() => { request.destroy(); reject(new Error('Node upload client stalled')); }, 3000);
    let responded = false;
    request.on('error', error => { if (!responded) { clearTimeout(timer); reject(error); } });
    request.on('response', response => {
      responded = true;
      const chunks = [];
      response.on('data', chunk => chunks.push(chunk));
      response.on('error', error => { clearTimeout(timer); request.destroy(); reject(error); });
      response.on('end', () => {
        clearTimeout(timer); request.destroy();
        resolve({ status: response.statusCode, headers: response.headers, body: Buffer.concat(chunks).toString() });
      });
    });
    // Deliberately never end the body: an early error must still deliver a response.
    request.write('--partial\r\nContent-Disposition: form-data; name="slug"\r\n\r\nalice\r\n');
  });
}

test('early 401, 413, 429 and full-queue 503 errors close and drain unfinished request bodies', async t => {
  const uploadQueue = createUploadQueue({ maxWaiting: 0 });
  const { base, upload } = await fixture(t, { uploadQueue });
  for (const [status, headers] of [
    [401, {}],
    [413, { Authorization: 'Bearer oversized', 'Content-Length': String(22 * 1024 * 1024) }],
  ]) {
    const response = await partialUpload(base, headers);
    assert.equal(response.status, status);
    assert.equal(response.headers.connection, 'close');
    assert.equal(typeof JSON.parse(response.body).error, 'string');
  }
  for (let i = 0; i < 10; i++) await upload('alice', { 'invalid.php': 'x' }, 'rate-user');
  const rate = await partialUpload(base, { Authorization: 'Bearer rate-user' });
  assert.equal(rate.status, 429);
  assert.equal(rate.headers.connection, 'close');
  const held = await Promise.all(Array.from({ length: 3 }, () => uploadQueue.acquire(new AbortController().signal)));
  t.after(() => held.forEach(release => release()));
  const full = await partialUpload(base, { Authorization: 'Bearer other-user' });
  assert.equal(full.status, 503);
  assert.equal(full.headers.connection, 'close');
  assert.equal(full.headers['retry-after'], '3');
});

test('Korean NFC/NFD uploads share one owner; encoded static/redirect/gallery/delete keep readable API URLs', async t => {
  const { upload, call, dataDir } = await fixture(t);
  const slug = '민수의게임';
  const nfd = slug.normalize('NFD');
  const address = `https://alluser.kr/${slug}/`;
  const response = await upload(` ${nfd} `, { 'index.html': 'first', 'css/main.css': 'body{}' });
  assert.equal(response.status, 200);
  assert.equal((await response.json()).url, address);
  assert.deepEqual(JSON.parse(await fs.readFile(path.join(dataDir, 'owners.json'), 'utf8')), { [slug]: 'test-class:user-a' });
  assert.deepEqual((await fs.readdir(path.join(dataDir, 'sites'))).map(name => name.normalize('NFC')), [slug]);
  const before = await fs.readlink(path.join(dataDir, 'sites', slug));
  for (const spelling of [slug, nfd]) {
    assert.equal(await (await call(`/${encodeURIComponent(spelling)}/`)).text(), repairedPage('first'));
    assert.equal(await (await call(`/${encodeURIComponent(spelling)}/css/main.css`)).text(), 'body{}');
    assert.deepEqual(await (await call(`/_api/check?slug=${encodeURIComponent(spelling)}`)).json(), { available: false });
    const redirect = await call(`/${encodeURIComponent(spelling)}?preview=1`, { redirect: 'manual' });
    assert.equal(redirect.status, 308);
    assert.equal(redirect.headers.get('location'), `/${encodeURIComponent(slug)}/?preview=1`);
    assert.match(redirect.headers.get('location'), /^[\x00-\x7f]+$/);
  }
  const home = await (await call('/')).text();
  assert.ok(!home.includes(slug) && !home.includes(encodeURIComponent(slug)), 'home lists no sites');
  assert.equal((await upload(nfd, { 'index.html': 'same class' }, 'user-b')).status, 200);
  assert.equal(await (await call(`/${encodeURIComponent(slug)}/`)).text(), repairedPage('same class'));
  assert.deepEqual(JSON.parse(await fs.readFile(path.join(dataDir, 'owners.json'), 'utf8')), {[slug]:'test-class:user-a'});
  assert.equal((await upload(nfd, { 'index.html': 'second' })).status, 200);
  assert.notEqual(await fs.readlink(path.join(dataDir, 'sites', slug)), before);
  assert.equal(await (await call(`/${encodeURIComponent(slug)}/`)).text(), repairedPage('second'));
  assert.deepEqual(await (await call('/_api/me', { headers: { Authorization: 'Bearer user-a' } })).json(), { slug, url: address });
  const deletion = await call(`/_api/sites/${encodeURIComponent(nfd)}`, { method: 'DELETE', headers: { 'x-admin-token': config.adminToken } });
  assert.equal(deletion.status, 204);
  assert.equal((await call(`/${encodeURIComponent(slug)}/`)).status, 404);
  assert.deepEqual(JSON.parse(await fs.readFile(path.join(dataDir, 'owners.json'), 'utf8')), {});
  await expectError(await call('/_api/sites/%zz', { method: 'DELETE', headers: { 'x-admin-token': config.adminToken } }), 400);
});

test('full 20-character NFD name survives multipart byte limits; uppercase ASCII normalizes on every route', async t => {
  const { upload, call } = await fixture(t);
  const slug = '각'.repeat(20);
  assert.equal((await upload(slug.normalize('NFD'), { 'index.html': 'max Korean' })).status, 200);
  assert.equal(await (await call(`/${encodeURIComponent(slug)}/`)).text(), repairedPage('max Korean'));
  const english = await upload(' MY-GAME ', { 'index.html': 'english' }, 'user-b');
  assert.equal((await english.json()).url, 'https://alluser.kr/my-game/');
  assert.deepEqual(await (await call('/_api/check?slug=MY-GAME')).json(), { available: false });
  assert.equal(await (await call('/MY-GAME/')).text(), repairedPage('english'));
  const redirect = await call('/MY-GAME', { redirect: 'manual' });
  assert.equal(redirect.headers.get('location'), '/my-game/');
  assert.equal((await call('/_api/sites/MY-GAME', { method: 'DELETE', headers: { 'x-admin-token': config.adminToken } })).status, 204);
});

function classroomAuth(accounts) {
  return async (url, init) => {
    const parsed = new URL(url);
    const token = init.headers.Authorization.slice(7);
    const account = accounts[token];
    assert.equal(init.headers.apikey, config.anonKey);
    assert.equal(init.redirect, 'error');
    if (parsed.pathname === '/auth/v1/user') return account ? Response.json({ id: account.user }) : new Response('', { status: 401 });
    if (parsed.pathname.endsWith('/v3_sessions')) {
      assert.equal(parsed.searchParams.get('user_id'), `eq.${account.user}`);
      assert.equal(parsed.searchParams.get('select'), 'student_id');
      return Response.json(account.student ? [{ student_id: account.student }] : []);
    }
    assert.equal(parsed.pathname, '/rest/v1/v3_students');
    if(parsed.searchParams.get('select')==='id,team') {
      const id=parsed.searchParams.get('id').slice(3);
      const owner=Object.values(accounts).find(a=>a.student===id&&a.class===account.class);
      return Response.json(owner?[{id,team:owner.team??1}]:[]);
    }
    assert.equal(parsed.searchParams.get('id'), `eq.${account.student}`);
    assert.equal(parsed.searchParams.get('select'), 'id,class_id,name,team');
    return Response.json([{ id: account.student, class_id: account.class, name: '시험 학생', team:account.team??1 }]);
  };
}
test('same student restores ownership; same-team reupload succeeds and other classes remain blocked', async t => {
  const accounts = {
    device1: { user: 'anon-1', class: 'class-a', student: 'student-a' },
    device2: { user: 'anon-2', class: 'class-a', student: 'student-a' },
    other: { user: 'anon-3', class: 'class-a', student: 'student-b' },
    otherClass: { user: 'anon-4', class: 'class-b', student: 'student-a' },
  };
  const { upload, call, dataDir } = await fixture(t, { fetchImpl: classroomAuth(accounts) });
  assert.equal((await upload('same-student', { 'index.html': 'first' }, 'device1')).status, 200);
  const headers = { Authorization: 'Bearer device2' };
  assert.equal((await (await call('/_api/me', { headers })).json()).slug, 'same-student');
  assert.deepEqual(await (await call('/_api/check?slug=same-student', { headers })).json(), { available: true });
  assert.equal((await upload('same-student', { 'index.html': 'second device' }, 'device2')).status, 200);
  assert.equal(await (await call('/same-student/')).text(), repairedPage('second device'));
  await expectError(await upload('other-slug', undefined, 'device2'), 409);
  assert.equal((await upload('same-student', {'index.html':'same-class update'}, 'other')).status,200);
  assert.equal(await (await call('/same-student/')).text(),repairedPage('same-class update'));
  for (const token of ['other', 'otherClass']) {
    if(token==='otherClass') await expectError(await upload('same-student', undefined, token), 409);
    assert.deepEqual(await (await call('/_api/check?slug=same-student', { headers: { Authorization: `Bearer ${token}` } })).json(), { available: token==='other' });
  }
  assert.deepEqual(JSON.parse(await fs.readFile(path.join(dataDir, 'owners.json'), 'utf8')), { 'same-student': 'class-a:student-a' });
});
test('legacy owner stays usable and migrates atomically on reupload; name/ID multipart cannot claim another owner', async t => {
  const accounts = { old: { user: 'old-user', class: 'class-a', student: 'student-a' }, fresh: { user: 'new-user', class: 'class-a', student: 'student-a' }, intruder: { user: 'intruder', class: 'class-a', student: 'student-b' } };
  const { store, upload, call, dataDir } = await fixture(t, { fetchImpl: classroomAuth(accounts) });
  await store.publish('legacy-site', 'old-user', [{ name: 'index.html', data: Buffer.from('old') }]);
  assert.equal((await (await call('/_api/me', { headers: { Authorization: 'Bearer old' } })).json()).slug, 'legacy-site');
  assert.equal((await upload('legacy-site', { 'index.html': 'migrated' }, 'old')).status, 200);
  assert.equal((await (await call('/_api/me', { headers: { Authorization: 'Bearer fresh' } })).json()).slug, 'legacy-site');
  const body = new FormData(); body.append('slug', 'legacy-site'); body.append('student_id', 'student-a'); body.append('class_id', 'class-a'); body.append('name', '시험 학생'); body.append('files', new Blob(['evil']), 'index.html');
  assert.notEqual((await call('/_api/upload', { method: 'POST', headers: { Authorization: 'Bearer intruder' }, body })).status, 200);
  assert.equal(await (await call('/legacy-site/')).text(), repairedPage('migrated'));
  assert.deepEqual(JSON.parse(await fs.readFile(path.join(dataDir, 'owners.json'), 'utf8')), { 'legacy-site': 'class-a:student-a' });
});
test('unlinked auth can use an existing legacy site but cannot publish a new site; lookup outages fail closed', async t => {
  const auth = classroomAuth({ unlinked: { user: 'legacy-user' } });
  const { store, upload, call } = await fixture(t, { fetchImpl: auth });
  await expectError(await upload('new-site', undefined, 'unlinked'), 403);
  await store.publish('legacy-site', 'legacy-user', [{ name: 'index.html', data: Buffer.from('old') }]);
  assert.equal((await upload('legacy-site', { 'index.html': 'retained' }, 'unlinked')).status, 200);
  assert.equal((await (await call('/_api/me', { headers: { Authorization: 'Bearer unlinked' } })).json()).slug, 'legacy-site');
  const broken = await fixture(t, { fetchImpl: async (url) => url.includes('/auth/v1/user') ? Response.json({ id: 'verified' }) : Response.json({ private: 'upstream' }, { status: 500 }) });
  await expectError(await broken.upload(), 503);
  assert.equal((await broken.call('/alice/')).status, 404);
});
test('all mutable assets revalidate with ETag; unchanged GET/HEAD return 304 and same-size rapid overwrite returns 200', async t => {
  const { upload, call } = await fixture(t);
  const files = { 'index.html': 'html-v1', 'style.css': 'css--v1', 'script.js': 'js---v1', '그림 한 장.png': 'png--v1' };
  assert.equal((await upload('cache-test', files)).status, 200);
  const validators = {};
  for (const name of Object.keys(files)) {
    const url = `/cache-test/${encodeURIComponent(name)}`;
    const first = await call(url); await first.arrayBuffer();
    assert.equal(first.headers.get('cache-control'), 'no-cache');
    const etag = first.headers.get('etag'); assert.match(etag, /^"[a-f0-9]{64}"$/); validators[name] = etag;
    for (const method of ['GET', 'HEAD']) {
      const unchanged = await call(url, { method, headers: { 'If-None-Match': etag } });
      assert.equal(unchanged.status, 304); assert.equal(await unchanged.text(), ''); assert.equal(unchanged.headers.get('cache-control'), 'no-cache');
    }
    assert.equal((await call(url, { headers: { 'If-None-Match': `"unknown", W/${etag}` } })).status, 304);
    assert.equal((await call(url, { headers: { 'If-None-Match': '"unknown"', 'If-Modified-Since': 'Wed, 01 Jan 2100 00:00:00 GMT' } })).status, 200);
  }
  const previousDate = (await call('/cache-test/index.html')).headers.get('last-modified');
  assert.equal((await upload('cache-test', Object.fromEntries(Object.entries(files).map(([name, text]) => [name, text.replace('v1', 'v2')])))).status, 200);
  assert.equal((await call('/cache-test/index.html', { headers: { 'If-Modified-Since': previousDate } })).status, 200);
  for (const name of Object.keys(files)) {
    const updated = await call(`/cache-test/${encodeURIComponent(name)}`, { headers: { 'If-None-Match': validators[name] } });
    assert.equal(updated.status, 200); assert.notEqual(updated.headers.get('etag'), validators[name]); assert.match(await updated.text(), /v2/);
  }
});

test('membership lookup never trusts malformed/missing student rows or a client-selected student identity', async t => {
  for (const body of [[], [{ id: 'someone-else', class_id: 'a', name: '다른 학생' }], [{ id: 'student-a', class_id: 'a:injected', name: '학생' }], [{ id: 'student-a', class_id: 'a' }]]) {
    const { upload } = await fixture(t, { fetchImpl: async url => {
      if (url.includes('/auth/v1/user')) return Response.json({ id: 'verified-user' });
      if (url.includes('/v3_sessions?')) return Response.json([{ student_id: 'student-a' }]);
      return Response.json(body);
    } });
    await expectError(await upload(), 403);
  }
  const { upload } = await fixture(t, { fetchImpl: async url => url.includes('/auth/v1/user') ? Response.json({ id: 'verified-user' }) : Response.json([{ student_id: 'a' }, { student_id: 'b' }]) });
  await expectError(await upload(), 503);
});

const completePage = body => `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"></head><body>${body}</body></html>`;
const archive = entries => Buffer.from(zipSync(Object.fromEntries(Object.entries(entries).map(([name,data])=>[name,typeof data==='string'?strToU8(data):data]))));
for (const [name,files,expected,asset] of [
  ['css-js-only',{'style.css':'body{color:red}','app.js':'document.body.textContent="hello"'},/href="style.css".*src="app.js"/,'style.css'],
  ['euc-kr',{'index.html':Buffer.concat([Buffer.from(completePage('TOKEN').split('TOKEN')[0]),Buffer.from([0xc7,0xd1,0xb1,0xdb]),Buffer.from(completePage('TOKEN').split('TOKEN')[1])])},/한글/],
  ['root-link',{'index.html':completePage('<link href="/style.css">'),'style.css':'body{}'},/href="style.css"/,'style.css'],
  ['case-link',{'index.html':completePage('<img src="IMAGE.PNG">'),'image.png':'image'},/src="image.png"/,'image.png'],
  ['folder-link',{'index.html':completePage('<img src="wrong/image.png">'),'assets/image.png':'image'},/src="assets\/image.png"/,'assets/image.png'],
  ['nested-zip',{'outer.zip':archive({'inner.zip':archive({'index.html':completePage('nested')})})},/nested/],
  ['fenced-html',{'index.html':'설명\n```html\n<h1>울타리</h1>\n```\n끝'},/<body><h1>울타리<\/h1>/],
  ['healthy-bytes',{'index.html':completePage('unchanged'),'style.css':'/* 그대로 */\r\nbody { color: red; }\n'},/unchanged/,'style.css'],
]) test(`autofix upload serves repaired bytes: ${name}`,async t=>{
  const {upload,call}=await fixture(t);
  const response=await upload('fix-test',files);assert.equal(response.status,200);
  const result=await response.json();assert.ok(Array.isArray(result.fixed));assert.deepEqual(result.missing,[]);
  assert.equal(result.fixed.length===0,name==='healthy-bytes');
  const served=await call('/fix-test/');assert.equal(served.status,200);assert.match(await served.text(),expected);
  if(asset)assert.deepEqual(Buffer.from(await (await call('/fix-test/'+asset)).arrayBuffer()),Buffer.from(files[asset]));
  if(name==='healthy-bytes')assert.deepEqual(Buffer.from(await (await call('/fix-test/')).arrayBuffer()),Buffer.from(files['index.html']));
});
test('autofix build source upload returns actionable error and does not publish',async t=>{
  const {upload,call}=await fixture(t);
  const error=await expectError(await upload('source-test',{'package.json':'{}','src/app.tsx':'export default 1','public/index.html':completePage('source')}),400);
  assert.match(error.error,/HTML 파일 하나로 만들어 줘/);assert.equal((await call('/source-test/')).status,404);
});
test('autofix code-upload applies same repairs; downloadable zip contains repaired bytes',async t=>{
  const {call}=await fixture(t,{config:{...config,uploadCode:'local-test-code'}});
  const body=new FormData();body.append('slug','paste-test');body.append('files',new Blob(['설명\n```html\n<h1>붙임</h1><img src="/PHOTO.PNG">\n```\n끝']),'index.html');body.append('files',new Blob(['png']),'photo.png');
  const response=await call('/_api/code-upload',{method:'POST',headers:{'X-Upload-Code':'local-test-code'},body});assert.equal(response.status,200);
  const result=await response.json();assert.ok(result.fixed.length);assert.deepEqual(result.missing,[]);
  const html=await (await call('/paste-test/')).text();assert.match(html,/src="photo.png"/);assert.doesNotMatch(html,/```|설명/);
  const {extractZip}=await import('../src/zip.js');const zip=extractZip(Buffer.from(await (await call('/_api/download/paste-test')).arrayBuffer()));assert.equal(zip.find(f=>f.name==='index.html').data.toString(),html);
});

test('final reupload rules: same team only, code isolation, availability, preserved owners and failed team lookup', async t => {
  const accounts={owner:{user:'user-owner',class:'class-a',student:'owner',team:1},mate:{user:'user-mate',class:'class-a',student:'mate',team:1},other:{user:'user-other',class:'class-a',student:'other',team:2},foreign:{user:'user-foreign',class:'class-b',student:'foreign',team:1}};
  let teamFailure=false,teamQueries=0;
  const auth=classroomAuth(accounts),uploadCode='test-reupload-code';
  const {upload,call,store,dataDir}=await fixture(t,{config:{...config,uploadCode},fetchImpl:(url,init)=>{
    if(url.includes('/api/site-published'))return Promise.resolve(Response.json({ok:true}));
    if(new URL(url).searchParams.get('select')==='id,team'){teamQueries++;if(teamFailure)return Promise.resolve(new Response('',{status:500}));}
    return auth(url,init);
  }});
  const owners=async()=>JSON.parse(await fs.readFile(path.join(dataDir,'owners.json'),'utf8'));
  const available=async(slug,user)=>(await (await call(`/_api/check?slug=${slug}`,{headers:{Authorization:`Bearer ${user}`}})).json()).available;
  let codeKey;
  const codeCheck=async (slug,key=codeKey)=>(await (await call('/_api/code-check',{method:'POST',headers:{'x-upload-code':uploadCode,'content-type':'application/json',...key?{'x-edit-key':key}:{}},body:JSON.stringify({slug})})).json()).available;
  const codeUpload=async(slug,text,key=codeKey)=>{const body=new FormData();body.append('slug',slug);body.append('files',new Blob([text]),'index.html');return call('/_api/code-upload',{method:'POST',headers:{'x-upload-code':uploadCode,...key?{'x-edit-key':key}:{}},body})};
  for(const [user,slug] of [['owner','owner-site'],['mate','mate-site'],['other','other-site'],['foreign','foreign-site']])assert.equal((await upload(slug,{'index.html':user,'old.txt':'old asset'},user)).status,200);
  await store.publish('legacy-site','legacy-user',[{name:'index.html',data:Buffer.from('legacy original')}]);
  const created=await codeUpload('code-site','code original');assert.equal(created.status,200);codeKey=(await created.json()).editKey;
  const initial=await owners();assert.match(initial['code-site'],/^key:[a-f0-9]{64}$/);
  assert.equal(await codeCheck('owner-site'),false);
  const denied=await expectError(await codeUpload('owner-site','blocked'),409);
  assert.equal(denied.error,'수업 계정으로 만든 주소예요. 교실 화면의 [내 웹페이지 올리기]에서 다시 올려요.');
  assert.equal(await (await call('/owner-site/')).text(),repairedPage('owner'));
  assert.equal(await codeCheck('code-site'),true);
  assert.equal((await codeUpload('code-site','code update')).status,200);
  // 11/16: a classroom account can no longer overwrite a code (edit key) site.
  assert.equal(await available('code-site','mate'),false);
  await expectError(await upload('code-site',{'index.html':'blocked'},'mate'),409);
  for(const slug of ['owner-site','mate-site']){
    assert.equal(await available(slug,'mate'),true);
    assert.equal((await upload(slug,{'index.html':'mate update'},'mate')).status,200);
    assert.equal(await (await call(`/${slug}/`)).text(),repairedPage('mate update'));
    assert.deepEqual(await owners(),initial);
  }
  assert.ok(teamQueries>0);
  assert.equal((await call('/owner-site/old.txt')).status,404);
  assert.equal((await upload('owner-site',{'index.html':'owner returns'},'owner')).status,200);
  assert.equal((await codeUpload('code-site','code returns')).status,200);
  assert.equal(await (await call('/code-site/')).text(),repairedPage('code returns'));
  assert.equal((await expectError(await codeUpload('code-site','no key',null),409)).reason,'needs_key');
  for(const slug of ['other-site','foreign-site','legacy-site','second-new-site']){
    assert.equal(await available(slug,'mate'),false);
    const body=await expectError(await upload(slug,{'index.html':'blocked'},'mate'),409);
    if(slug==='other-site')assert.equal(body.error,'다른 팀이 쓰는 주소예요. 다른 이름을 골라요.');
  }
  // A lookup outage must never grant same-team access.
  teamFailure=true;
  assert.equal(await available('owner-site','mate'),false);
  await expectError(await upload('owner-site',{'index.html':'blocked'},'mate'),409);
  assert.equal(await available('mate-site','mate'),true);
  assert.equal(await (await call('/owner-site/')).text(),repairedPage('owner returns'));
  assert.equal(await (await call('/other-site/')).text(),repairedPage('other'));
  assert.equal(await (await call('/foreign-site/')).text(),repairedPage('foreign'));
  assert.equal(await (await call('/legacy-site/')).text(),'legacy original');
  assert.equal((await call('/second-new-site/')).status,404);
  assert.deepEqual(await owners(),initial);
});
