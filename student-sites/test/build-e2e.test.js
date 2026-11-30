// Real install + build through the real builder service and the read-only registry relay.
// Needs internet for npm packages. Run: BUILD_E2E=1 npm test  (skipped otherwise)
// This runs the builder as the current user (no uid switch / container limits): it proves the
// build pipeline, not the container isolation, which only the Docker deployment provides.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createApp } from '../src/server.js';
import { createBuilder, builderConfig } from '../builder/server.js';

const enabled = process.env.BUILD_E2E === '1';
const root = fileURLToPath(new URL('..', import.meta.url));
const CODE = 'e2e-code';
const RELAY_PORT = 48731;

async function readTree(dir, prefix = '') {
  const out = {};
  for (const entry of await fs.readdir(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) Object.assign(out, await readTree(full, `${prefix}${entry.name}/`));
    else out[prefix + entry.name] = await fs.readFile(full);
  }
  return out;
}

test('real React+TS+Vite build, subpath assets, SPA route, failure keeps site, clean env, timeout kill', { skip: !enabled, timeout: 600_000 }, async t => {
  const relay = spawn(process.execPath, [path.join(root, 'builder/registry-proxy.js')], { env: { ...process.env, REGISTRY_PORT: String(RELAY_PORT), REGISTRY_PUBLIC_URL: `http://127.0.0.1:${RELAY_PORT}` }, stdio: 'ignore' });
  t.after(() => relay.kill());
  await new Promise(r => setTimeout(r, 500));
  const work = await fs.mkdtemp(path.join(os.tmpdir(), 'builder-work-'));
  const dataDir = await fs.mkdtemp(path.join(os.tmpdir(), 'sites-e2e-'));
  process.env.E2E_PARENT_SECRET = 'parent-secret-value';
  const builder = createBuilder({ ...builderConfig({ BUILDER_WORK_DIR: work, BUILDER_REGISTRY: `http://127.0.0.1:${RELAY_PORT}`, BUILDER_BUILD_TIMEOUT_MS: '60000' }) });
  await new Promise(r => builder.server.listen(0, '127.0.0.1', r));
  const app = await createApp({ dataDir, config: { supabaseUrl: 'https://auth.invalid', anonKey: 'k', adminToken: 'a', allowedOrigins: [], uploadCode: CODE, build: { builderUrl: `http://127.0.0.1:${builder.server.address().port}` } } });
  await new Promise(r => app.server.listen(0, '127.0.0.1', r));
  t.after(async () => {
    app.server.closeAllConnections(); app.server.close(); builder.server.closeAllConnections(); builder.server.close();
    await fs.rm(work, { recursive: true, force: true }); await fs.rm(dataDir, { recursive: true, force: true });
  });
  const base = `http://127.0.0.1:${app.server.address().port}`;
  const keys = new Map(), jobKeys = new Map();
  const upload = async (slug, files) => {
    const body = new FormData(); body.append('slug', slug);
    for (const [name, data] of Object.entries(files)) body.append('files', new Blob([data]), name);
    const response = await fetch(`${base}/_api/code-upload`, { method: 'POST', headers: { 'X-Upload-Code': CODE, ...(keys.has(slug) ? { 'X-Edit-Key': keys.get(slug) } : {}) }, body });
    const json = await response.clone().json();
    if (json.editKey) keys.set(slug, json.editKey);
    if (json.build) jobKeys.set(json.build.id, keys.get(slug));
    return response;
  };
  const wait = async id => {
    const phases = new Set();
    for (;;) {
      const s = await (await fetch(`${base}/_api/builds/${id}`, { headers: { 'X-Edit-Key': jobKeys.get(id) } })).json();
      phases.add(s.status);
      if (['done', 'failed'].includes(s.status)) return { ...s, phases: [...phases] };
      await new Promise(r => setTimeout(r, 200));
    }
  };
  const source = await readTree(path.join(root, 'fixtures/vite-react-ts'));
  const project = Object.fromEntries(Object.entries(source).map(([k, v]) => [`vite-react-ts/${k}`, v]));
  const slug = '빌드시험', enc = encodeURIComponent(slug);

  // 1) Real build succeeds and is served under /<slug>/.
  const accepted = await upload(slug, { ...project, 'vite-react-ts/node_modules/junk/index.js': 'x', 'vite-react-ts/.env': 'VITE_SECRET=1' });
  assert.equal(accepted.status, 202);
  const ok = await wait((await accepted.json()).build.id);
  assert.equal(ok.status, 'done', JSON.stringify(ok, null, 1));
  assert.ok(ok.phases.includes('installing') || ok.phases.includes('building'));
  const html = await (await fetch(`${base}/${enc}/`)).text();
  const assets = [...html.matchAll(/(?:src|href)="([^"]+\.(?:js|css))"/g)].map(m => m[1]);
  assert.ok(assets.length >= 2, html);
  for (const asset of assets) {
    assert.ok(decodeURI(asset).startsWith(`/${slug}/assets/`), `asset under subpath: ${asset}`);
    const response = await fetch(base + encodeURI(decodeURI(asset)));
    assert.equal(response.status, 200, asset);
    if (asset.endsWith('.js')) {
      const code = await response.text();
      const chunk = /About-[\w-]+\.js/.exec(code)?.[0];
      assert.ok(chunk, 'lazy chunk referenced');
      assert.equal((await fetch(`${base}/${enc}/assets/${chunk}`)).status, 200, 'lazy chunk served');
    }
  }
  const route = await fetch(`${base}/${enc}/about`);
  assert.equal(route.status, 200); assert.match(await route.text(), /<div id="root">/);

  // 2) A TypeScript error fails with a student hint and keeps the published site.
  const broken = { ...project, 'vite-react-ts/src/About.tsx': 'const n: string = 1;\nexport default function About() { return <p>{n}</p>; }' };
  const failed = await wait((await (await upload(slug, broken)).json()).build.id);
  assert.equal(failed.status, 'failed');
  assert.equal(failed.kept, true);
  assert.match(failed.hint, /TypeScript/);
  assert.ok(failed.log.some(l => /TS2322/.test(l)), failed.log.join('\n'));
  assert.equal(await (await fetch(`${base}/${enc}/`)).text(), html, 'previous site untouched');

  // 3) Build scripts get a clean environment (no parent secrets) and only their own folder.
  const probe = {
    'p/package.json': JSON.stringify({ scripts: { build: 'node build.cjs' } }),
    'p/build.cjs': "const fs=require('fs');fs.mkdirSync('dist',{recursive:true});fs.writeFileSync('dist/index.html','<pre>'+JSON.stringify(Object.keys(process.env).sort())+'|'+(process.env.E2E_PARENT_SECRET||'none')+'|'+process.cwd()+'</pre>')",
    'p/index.html': '<h1>src</h1>',
  };
  const probed = await wait((await (await upload('env-probe', probe)).json()).build.id);
  assert.equal(probed.status, 'done', JSON.stringify(probed));
  const shown = await (await fetch(`${base}/env-probe/`)).text();
  assert.match(shown, /\|none\|/);
  assert.doesNotMatch(shown, /parent-secret-value|UPLOAD_CODE|ADMIN_TOKEN|SUPABASE/);

  // 4) A build that never ends is killed at the time limit and its folder removed.
  const slowBuilder = createBuilder({ ...builderConfig({ BUILDER_WORK_DIR: work, BUILDER_BUILD_TIMEOUT_MS: '1500' }) });
  const started = Date.now();
  const result = await slowBuilder.build(Buffer.from(''), { base: '/x/', tool: 'other' }, () => {}).catch(e => e);
  assert.ok(result, 'empty bundle handled');
  const { packBundle } = await import('../src/bundle.js');
  const hang = await slowBuilder.build(packBundle([
    { name: 'package.json', data: Buffer.from(JSON.stringify({ scripts: { build: "node -e \"setInterval(()=>{},1000)\"" } })) },
  ]), { base: '/x/', tool: 'other' }, () => {});
  assert.equal(hang.code, 'build_timeout');
  assert.ok(Date.now() - started < 30_000);
  assert.deepEqual(await fs.readdir(work), [], 'work folders cleaned');
});
