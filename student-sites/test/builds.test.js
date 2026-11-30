// Folder auto-build: queue, status access, supersede ordering, preservation, detection.
// The builder here is a fake HTTP service speaking the real NDJSON protocol; the real
// React+TS+Vite build is in test/build-e2e.test.js (BUILD_E2E=1).
import test from 'node:test';
import assert from 'node:assert/strict';
import * as fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import { createApp, loadConfig } from '../src/server.js';
import { packBundle, unpackBundle } from '../src/bundle.js';
import { detectProject } from '../src/project-detect.js';
import { readFileSync } from 'node:fs';

const CODE = 'local-test-code';
const config = { supabaseUrl: 'https://auth.invalid', anonKey: 'k', adminToken: 'test-admin-token', allowedOrigins: ['https://hy.alluser.kr'], uploadCode: CODE };
const viteSource = {
  'my-app/package.json': JSON.stringify({ scripts: { build: 'vite build' }, devDependencies: { vite: '6.0.3' } }),
  'my-app/index.html': '<!doctype html><div id="root"></div><script type="module" src="/src/main.js"></script>',
  'my-app/src/main.js': 'document.body.append("hi")',
};
const builtSite = (title = '빌드됨') => [
  { name: 'index.html', data: Buffer.from(`<!doctype html><html><head><script type="module" src="/a/assets/app.js"></script></head><body><h1>${title}</h1></body></html>`) },
  { name: 'assets/app.js', data: Buffer.from('console.log(1)') },
];

async function fakeBuilder(t) {
  const calls = [];
  let behave = async () => ({ ok: true, output: builtSite() });
  const server = http.createServer(async (request, response) => {
    const chunks = []; for await (const c of request) chunks.push(c);
    const call = { files: unpackBundle(Buffer.concat(chunks)), base: decodeURIComponent(request.headers['x-build-base']), tool: request.headers['x-build-tool'] };
    calls.push(call);
    response.writeHead(200, { 'Content-Type': 'application/x-ndjson' });
    const emit = e => response.write(JSON.stringify(e) + '\n');
    emit({ phase: 'installing' }); emit({ log: '/work/0f8fad5b-d9cb-469f-a165-70867728950e/app added 3 packages' });
    const result = await behave(call, emit);
    emit({ done: true, ok: result.ok, code: result.code, tail: result.tail || [], output: result.ok ? packBundle(result.output).toString('base64') : undefined });
    response.end();
  });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  t.after(() => { server.closeAllConnections(); server.close(); });
  return { url: `http://127.0.0.1:${server.address().port}`, calls, set: fn => { behave = fn; } };
}

async function fixture(t, { builderUrl, build = {} } = {}) {
  const dataDir = await fs.mkdtemp(path.join(os.tmpdir(), 'student-sites-build-'));
  const fetchImpl = async (url, init) => {
    if (!String(url).startsWith('https://auth.invalid')) return fetch(url, init);
    const token = init.headers.Authorization.slice(7);
    if (url.includes('/rest/v1/v3_sessions?')) return Response.json([{ student_id: token }]);
    if (url.includes('/rest/v1/v3_students?')) { const id = new URL(url).searchParams.get('id').slice(3); return Response.json([{ id, class_id: 'c', name: '학생', team: id === 'b' ? 2 : 1 }]); }
    return Response.json({ id: token });
  };
  const app = await createApp({ dataDir, config: { ...config, build: { builderUrl, ...build } }, fetchImpl });
  await new Promise(r => app.server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${app.server.address().port}`;
  t.after(async () => { app.server.closeAllConnections(); await new Promise(r => app.server.close(r)); await fs.rm(dataDir, { recursive: true, force: true }); });
  const call = (route, options) => fetch(base + route, options);
  const form = (slug, files) => { const body = new FormData(); body.append('slug', slug); for (const [name, content] of Object.entries(files)) body.append('files', new Blob([content]), name); return body; };
  // Like the browser: remember the edit key per address, send it on re-upload and status polling.
  const keys = new Map(), jobKeys = new Map();
  const codeUpload = async (slug, files, key = keys.get(slug)) => {
    const response = await call('/_api/code-upload', { method: 'POST', headers: { 'X-Upload-Code': CODE, ...(key ? { 'X-Edit-Key': key } : {}) }, body: form(slug, files) });
    const body = await response.clone().json().catch(() => ({}));
    if (body.editKey) keys.set(slug, body.editKey);
    if (body.build) jobKeys.set(body.build.id, body.editKey || key);
    return response;
  };
  const bearerUpload = (slug, files, user = 'a') => call('/_api/upload', { method: 'POST', headers: { Authorization: `Bearer ${user}` }, body: form(slug, files) });
  const status = (id, headers = jobKeys.has(id) ? { 'X-Edit-Key': jobKeys.get(id) } : {}) => call(`/_api/builds/${id}`, { headers });
  async function waitFor(id, done = s => ['done', 'failed'].includes(s.status), headers) {
    for (let i = 0; i < 200; i++) { const s = await (await status(id, headers)).json(); if (done(s)) return s; await new Promise(r => setTimeout(r, 15)); }
    throw new Error('timeout');
  }
  return { ...app, dataDir, base, call, codeUpload, bearerUpload, status, waitFor, keys };
}

test('build project: 202 + queued → done, junk/secrets never reach the builder, page served at subpath', async t => {
  const builder = await fakeBuilder(t);
  const { codeUpload, waitFor, call } = await fixture(t, { builderUrl: builder.url });
  const response = await codeUpload('민수', { ...viteSource, 'my-app/.env': 'SECRET=1', 'my-app/node_modules/x/index.js': 'x', 'my-app/.git/config': 'x', 'my-app/.npmrc': '//registry/:_authToken=x', 'my-app/src/.DS_Store': 'x' });
  assert.equal(response.status, 202);
  const { build } = await response.json();
  assert.match(build.id, /^[0-9a-f]{32}$/);
  assert.equal(build.statusUrl, `/_api/builds/${build.id}`);
  const final = await waitFor(build.id);
  assert.equal(final.status, 'done', JSON.stringify(final));
  assert.equal(final.url, 'https://alluser.kr/민수/');
  for (const key of ['createdAt', 'phaseStartedAt', 'updatedAt', 'finishedAt']) assert.ok(!Number.isNaN(Date.parse(final[key])), key);
  assert.deepEqual(final.limits, { installSeconds: 240, buildSeconds: 180, waitSeconds: 900 });
  assert.equal(final.position, 0);
  assert.ok(final.log.every(line => !line.includes('/work/')), 'internal paths removed from logs');
  const sent = builder.calls[0].files.map(f => f.name).sort();
  assert.deepEqual(sent, ['index.html', 'package.json', 'src/main.js']);
  assert.equal(builder.calls[0].base, '/민수/');
  assert.equal(builder.calls[0].tool, 'vite');
  const page = await call(`/${encodeURIComponent('민수')}/`);
  assert.match(await page.text(), /빌드됨/);
  assert.equal((await call(`/${encodeURIComponent('민수')}/assets/app.js`)).status, 200);
  // History routes of a built app fall back to index.html; files and dot markers do not.
  const route = await call(`/${encodeURIComponent('민수')}/about/team`);
  assert.equal(route.status, 200); assert.match(route.headers.get('content-type'), /text\/html/);
  assert.equal((await call(`/${encodeURIComponent('민수')}/missing.js`)).status, 404);
  assert.equal((await call(`/${encodeURIComponent('민수')}/.site.json`)).status, 404);
  const zip = Buffer.from(await (await call(`/_api/download/${encodeURIComponent('민수')}`)).arrayBuffer());
  assert.ok(!zip.includes(Buffer.from('.site.json')) && !zip.includes(Buffer.from('package.json')), 'download = published result only');
});

test('status access: only the edit key of the job reads it, another student gets 404, CORS origin enforced', async t => {
  const builder = await fakeBuilder(t);
  const { codeUpload, bearerUpload, status, waitFor, call, base } = await fixture(t, { builderUrl: builder.url });
  const { build, editKey } = await (await codeUpload('codesite', viteSource)).json();
  assert.ok(editKey, 'new address returns its edit key with the 202');
  // The shared upload code alone no longer reads a build; another site's key does not either.
  assert.equal((await status(build.id, { 'X-Upload-Code': CODE })).status, 404);
  assert.equal((await status(build.id, {})).status, 404);
  const otherKey = (await (await codeUpload('codesite2', { 'index.html': 'x' })).json()).editKey;
  assert.equal((await status(build.id, { 'X-Edit-Key': otherKey })).status, 404);
  assert.equal((await status(build.id, { 'X-Edit-Key': editKey.toUpperCase().replace(/-/g, ' ') })).status, 200, 'case/spacing ignored');
  assert.equal((await status('0'.repeat(32))).status, 404);
  assert.equal((await status('../../owners.json')).status, 404);
  await waitFor(build.id);
  const mine = await (await bearerUpload('teamsite', viteSource, 'a')).json();
  const view = await waitFor(mine.build.id, undefined, { Authorization: 'Bearer a' });
  assert.equal(view.status, 'done');
  const other = await status(mine.build.id, { Authorization: 'Bearer b' });
  assert.equal(other.status, 404);
  assert.doesNotMatch(await other.text(), /teamsite/);
  assert.equal((await call(`/_api/builds/${mine.build.id}`, { headers: { Authorization: 'Bearer a', Origin: 'https://evil.example' } })).status, 403);
  const same = await call(`/_api/builds/${mine.build.id}`, { headers: { Authorization: 'Bearer a', Origin: base } });
  assert.equal(same.status, 200, 'same-origin status polling');
  const allowed = await call(`/_api/builds/${mine.build.id}`, { headers: { Authorization: 'Bearer a', Origin: 'https://hy.alluser.kr' } });
  assert.equal(allowed.headers.get('access-control-allow-origin'), 'https://hy.alluser.kr');
});

test('failed rebuild keeps the previous site and explains the error in student words', async t => {
  const builder = await fakeBuilder(t);
  const { codeUpload, waitFor, call } = await fixture(t, { builderUrl: builder.url });
  await waitFor((await (await codeUpload('keepme', viteSource)).json()).build.id);
  builder.set(async () => ({ ok: false, code: 'build_failed', tail: ["src/App.tsx(3,7): error TS2322: Type 'number' is not assignable to type 'string'."] }));
  const failed = await waitFor((await (await codeUpload('keepme', viteSource)).json()).build.id);
  assert.equal(failed.status, 'failed');
  assert.equal(failed.kept, true);
  assert.match(failed.error, /오류/);
  assert.match(failed.hint, /TypeScript/);
  assert.ok(failed.log.some(line => line.includes('TS2322')));
  assert.match(await (await call('/keepme/')).text(), /빌드됨/);
  // A builder that is down is also a clean failure with the old site intact.
  const offline = await fixture(t, { builderUrl: 'http://127.0.0.1:9' });
  const gone = await offline.waitFor((await (await offline.codeUpload('offsite', viteSource)).json()).build.id);
  assert.equal(gone.status, 'failed'); assert.match(gone.error, /빌드 서버/);
});

test('same-address ordering: a newer direct upload wins over a slower older build', async t => {
  const builder = await fakeBuilder(t);
  let release; const gate = new Promise(r => { release = r; });
  builder.set(async (_call, emit) => { emit({ phase: 'building' }); await gate; return { ok: true, output: builtSite('옛 빌드') }; });
  const { codeUpload, waitFor, call } = await fixture(t, { builderUrl: builder.url });
  const { build } = await (await codeUpload('race', viteSource)).json();
  await waitFor(build.id, s => s.status === 'building');
  assert.equal((await codeUpload('race', { 'index.html': '<h1>새 HTML</h1>' })).status, 200);
  release();
  const final = await waitFor(build.id);
  assert.equal(final.status, 'failed');
  assert.match(final.error, /더 나중에 올린/);
  assert.match(await (await call('/race/')).text(), /새 HTML/);
});

test('bounded queue: concurrency 1, positions, supersede of queued job, 503 when full', async t => {
  const builder = await fakeBuilder(t);
  let release; const gate = new Promise(r => { release = r; });
  builder.set(async () => { await gate; return { ok: true, output: builtSite() }; });
  const { codeUpload, status, waitFor } = await fixture(t, { builderUrl: builder.url, build: { maxWaiting: 2 } });
  const first = (await (await codeUpload('q-one', viteSource)).json()).build;
  await waitFor(first.id, s => s.status === 'installing');
  const second = (await (await codeUpload('q-two', viteSource)).json()).build;
  const third = (await (await codeUpload('q-three', viteSource)).json()).build;
  assert.deepEqual([second.position, second.ahead, third.position, third.ahead], [1, 1, 2, 2]);
  const full = await codeUpload('q-four', viteSource);
  assert.equal(full.status, 503); assert.equal(full.headers.get('retry-after'), '30');
  assert.match((await full.json()).error, /기다리는 친구가 많아요/);
  // Re-uploading the same address replaces its waiting job instead of taking a new slot.
  const again = (await (await codeUpload('q-three', viteSource)).json()).build;
  const old = await (await status(third.id)).json();
  assert.equal(old.status, 'failed'); assert.match(old.error, /더 나중에/);
  assert.equal(builder.calls.length, 1, 'only one build runs at a time');
  release();
  for (const id of [first.id, second.id, again.id]) assert.equal((await waitFor(id)).status, 'done');
});

test('detection: prebuilt dist published as is, SSR/server projects explained, traversal rejected', async t => {
  const builder = await fakeBuilder(t);
  const { codeUpload, call } = await fixture(t, { builderUrl: builder.url });
  const pre = await codeUpload('prebuilt', { ...viteSource, 'my-app/dist/index.html': '<h1>DIST 결과</h1>' });
  assert.equal(pre.status, 200);
  assert.match((await pre.json()).fixed[0], /dist 폴더를 그대로/);
  assert.match(await (await call('/prebuilt/')).text(), /DIST 결과/);
  assert.equal(builder.calls.length, 0);
  const next = await codeUpload('nextapp', { 'package.json': JSON.stringify({ scripts: { build: 'next build' }, dependencies: { next: '15.0.0' } }), 'app/page.tsx': 'x' });
  assert.equal(next.status, 400); assert.match((await next.json()).error, /Next\.js/);
  const express = await codeUpload('srv', { 'package.json': JSON.stringify({ scripts: { start: 'node server.js' }, dependencies: { express: '4' } }), 'server.js': 'x' });
  assert.equal(express.status, 400); assert.match((await express.json()).error, /서버 프로그램/);
  const evil = await codeUpload('evil', { ...viteSource, '../escape.js': 'x' });
  assert.equal(evil.status, 400);
  assert.throws(() => detectProject([{ name: 'a/package.json', data: Buffer.from('{bad') }]), /package\.json 형식/);
  assert.equal(detectProject([{ name: 'index.html', data: Buffer.from('<h1>x</h1>') }]), null);
  // Plain static site with a package.json but no build script keeps the old path.
  assert.equal(detectProject([{ name: 'package.json', data: Buffer.from('{"name":"x"}') }, { name: 'index.html', data: Buffer.from('<h1>x</h1>') }]), null);
});

test('without a builder the feature says so instead of faking a build with AI', async t => {
  const { codeUpload } = await fixture(t, {});
  const response = await codeUpload('nobuilder', viteSource);
  assert.equal(response.status, 503);
  assert.match((await response.json()).error, /자동 빌드 기능이 아직/);
});

test('config: builder URL and build limits from environment, bundle copy in builder matches', () => {
  const env = { SUPABASE_URL: 'https://auth.invalid', SUPABASE_ANON_KEY: 'k', ADMIN_TOKEN: 't' };
  assert.equal(loadConfig(env).build.builderUrl, undefined);
  const c = loadConfig({ ...env, BUILDER_URL: 'http://student-builder:8091', BUILD_CONCURRENCY: '2', BUILD_MAX_WAITING: '5', BUILD_WAIT_SECONDS: '60' }).build;
  assert.deepEqual(c, { builderUrl: 'http://student-builder:8091', concurrency: 2, maxWaiting: 5, waitMs: 60_000 });
  assert.throws(() => loadConfig({ ...env, BUILDER_URL: 'file:///x' }));
  assert.equal(readFileSync(new URL('../builder/bundle.js', import.meta.url), 'utf8'), readFileSync(new URL('../src/bundle.js', import.meta.url), 'utf8'));
});
