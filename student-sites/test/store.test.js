import test from 'node:test';
import assert from 'node:assert/strict';
import * as fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { createStore } from '../src/store.js';

const files = content => [{ name: 'index.html', data: Buffer.from(content) }];
async function fixture(t) {
  const dataDir = await fs.mkdtemp(path.join(os.tmpdir(), 'student-sites-storage-'));
  t.after(() => fs.rm(dataDir, { recursive: true, force: true }));
  return { dataDir, store: await createStore(dataDir) };
}
async function read(store) {
  const opened = await store.open('alice', 'index.html');
  assert.ok(opened);
  try { return await opened.handle.readFile('utf8'); }
  finally { await opened.handle.close(); }
}

test('atomic replacement: continuous readers observe complete old or new content, never a missing site', async t => {
  const { store } = await fixture(t);
  const old = 'old'.repeat(20_000);
  const fresh = 'new'.repeat(20_000);
  await store.publish('alice', 'user-a', files(old));
  const reading = (async () => {
    for (let i = 0; i < 40; i++) assert.ok([old, fresh].includes(await read(store)));
  })();
  await store.publish('alice', 'user-a', files(fresh));
  await reading;
  assert.equal(await read(store), fresh);
});
test('opened descriptors remain readable through replacement and deletion', async t => {
  const { store } = await fixture(t);
  await store.publish('alice', 'user-a', files('before'));
  const first = await store.open('alice', 'index.html');
  await store.publish('alice', 'user-a', files('after'));
  assert.equal(await first.handle.readFile('utf8'), 'before');
  await first.handle.close();
  const second = await store.open('alice', 'index.html');
  await store.remove('alice');
  assert.equal(await second.handle.readFile('utf8'), 'after');
  await second.handle.close();
});
test('persistent ownership and content survive restart; abandoned staging/releases are collected', async t => {
  const { dataDir, store } = await fixture(t);
  await store.publish('alice', 'user-a', files('persisted'));
  await fs.mkdir(path.join(dataDir, '.staging', randomUUID()));
  await fs.mkdir(path.join(dataDir, '.releases', randomUUID()));
  const restarted = await createStore(dataDir);
  assert.deepEqual(await restarted.me('user-a'), { slug: 'alice', url: 'https://alluser.kr/alice/' });
  assert.equal(await read(restarted), 'persisted');
  assert.equal((await fs.readdir(path.join(dataDir, '.releases'))).length, 1);
  assert.deepEqual(await fs.readdir(path.join(dataDir, '.staging')), []);
});
test('failure before pointer switch preserves old content and leaves no staged release', async t => {
  const { dataDir, store } = await fixture(t);
  await store.publish('alice', 'user-a', files('before'));
  // A directory blocks atomic journal replacement, simulating a storage write failure.
  await fs.mkdir(path.join(dataDir, '.transaction.json'));
  await assert.rejects(store.publish('alice', 'user-a', files('after')));
  assert.equal(await read(store), 'before');
  assert.deepEqual(await store.me('user-a'), { slug: 'alice', url: 'https://alluser.kr/alice/' });
  assert.equal((await fs.readdir(path.join(dataDir, '.releases'))).length, 1);
  assert.deepEqual(await fs.readdir(path.join(dataDir, '.staging')), []);
});
test('restart rolls back interrupted first claim before pointer switch', async t => {
  const { dataDir } = await fixture(t);
  const newTarget = `../.releases/${randomUUID()}`;
  await fs.mkdir(path.resolve(dataDir, 'sites', newTarget));
  await fs.writeFile(path.join(dataDir, 'owners.json'), JSON.stringify({ alice: 'user-a' }));
  await fs.writeFile(path.join(dataDir, '.transaction.json'), JSON.stringify({ slug: 'alice', before: null, after: 'user-a', oldTarget: null, newTarget }));
  const restarted = await createStore(dataDir);
  assert.equal(await restarted.me('user-a'), null);
  assert.equal(await restarted.available('alice'), true);
  assert.deepEqual(JSON.parse(await fs.readFile(path.join(dataDir, 'owners.json'), 'utf8')), {});
  assert.deepEqual(await fs.readdir(path.join(dataDir, '.releases')), []);
});
test('restart finishes committed replacement and deletion using pointer as commit point', async t => {
  const { dataDir, store } = await fixture(t);
  await store.publish('alice', 'user-a', files('before'));
  const oldTarget = await fs.readlink(path.join(dataDir, 'sites/alice'));
  const newTarget = `../.releases/${randomUUID()}`;
  await fs.mkdir(path.resolve(dataDir, 'sites', newTarget));
  await fs.writeFile(path.resolve(dataDir, 'sites', newTarget, 'index.html'), 'after');
  await fs.writeFile(path.join(dataDir, '.transaction.json'), JSON.stringify({ slug: 'alice', before: 'user-a', after: 'user-a', oldTarget, newTarget }));
  await fs.symlink(newTarget, path.join(dataDir, 'sites/.swap-test'));
  await fs.rename(path.join(dataDir, 'sites/.swap-test'), path.join(dataDir, 'sites/alice'));
  const restarted = await createStore(dataDir);
  assert.equal(await read(restarted), 'after');
  assert.equal((await fs.readdir(path.join(dataDir, '.releases'))).length, 1);
  await fs.writeFile(path.join(dataDir, '.transaction.json'), JSON.stringify({ slug: 'alice', before: 'user-a', after: null, oldTarget: newTarget, newTarget: null }));
  await fs.unlink(path.join(dataDir, 'sites/alice'));
  const deleted = await createStore(dataDir);
  assert.equal(await deleted.me('user-a'), null);
  assert.deepEqual(await fs.readdir(path.join(dataDir, '.releases')), []);
});
test('corrupt ownership fails closed without erasing persisted files', async t => {
  const { dataDir, store } = await fixture(t);
  await store.publish('alice', 'user-a', files('keep me'));
  await fs.writeFile(path.join(dataDir, 'owners.json'), 'bad JSON');
  await assert.rejects(createStore(dataDir));
  assert.equal(await fs.readFile(path.join(dataDir, 'sites/alice/index.html'), 'utf8'), 'keep me');
});

test('missing ownership file fails closed before any published data is collected', async t => {
  const { dataDir, store } = await fixture(t);
  await store.publish('alice', 'user-a', files('keep me'));
  await fs.unlink(path.join(dataDir, 'owners.json'));
  await assert.rejects(createStore(dataDir));
  assert.equal(await fs.readFile(path.join(dataDir, 'sites/alice/index.html'), 'utf8'), 'keep me');
});

test('ordinary slug matching an Object prototype property persists and recovers correctly', async t => {
  const { dataDir, store } = await fixture(t);
  assert.equal(await store.available('constructor'), true);
  await store.publish('constructor', 'user-a', files('content'));
  const target = await fs.readlink(path.join(dataDir, 'sites/constructor'));
  // Recreate a crash just after the initial publication commit.
  await fs.writeFile(path.join(dataDir, '.transaction.json'), JSON.stringify({ slug: 'constructor', before: null, after: 'user-a', oldTarget: null, newTarget: target }));
  const restarted = await createStore(dataDir);
  assert.deepEqual(await restarted.me('user-a'), { slug: 'constructor', url: 'https://alluser.kr/constructor/' });
  await restarted.remove('constructor');
  assert.equal(await restarted.available('constructor'), true);
});

test('Korean symlink publication is atomic, canonical and persistent across restart', async t => {
  const { dataDir, store } = await fixture(t);
  const slug = '민수의게임';
  const nfd = slug.normalize('NFD');
  await store.publish(nfd, 'user-a', files('before'));
  const first = await store.open(nfd, 'index.html');
  assert.ok(first);
  await store.publish(slug, 'user-a', files('after'));
  assert.equal(await first.handle.readFile('utf8'), 'before');
  await first.handle.close();
  const restarted = await createStore(dataDir);
  assert.deepEqual(await restarted.me('user-a'), { slug, url: `https://alluser.kr/${slug}/` });
  assert.equal(await restarted.available(nfd), false);
  const current = await restarted.open(nfd, 'index.html');
  assert.equal(await current.handle.readFile('utf8'), 'after');
  await current.handle.close();
  const oldTarget = await fs.readlink(path.join(dataDir, 'sites', slug));
  await fs.writeFile(path.join(dataDir, '.transaction.json'), JSON.stringify({ slug, before: 'user-a', after: null, oldTarget, newTarget: null }));
  await fs.unlink(path.join(dataDir, 'sites', slug));
  const deleted = await createStore(dataDir);
  assert.equal(await deleted.me('user-a'), null);
  assert.deepEqual(await fs.readdir(path.join(dataDir, '.releases')), []);
});

test('previous English addresses, including long names and final hyphen, remain readable after restart', async t => {
  const { dataDir, store } = await fixture(t);
  const slugs = ['my-game', 'a'.repeat(30), 'game-'];
  for (const slug of slugs) await store.publish(slug, slug, files(slug));
  const restarted = await createStore(dataDir);
  for (const slug of slugs) {
    assert.deepEqual(await restarted.me(slug), { slug, url: `https://alluser.kr/${slug}/` });
    const opened = await restarted.open(slug, 'index.html');
    assert.equal(await opened.handle.readFile('utf8'), slug);
    await opened.handle.close();
  }
});
