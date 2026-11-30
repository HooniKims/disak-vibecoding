import test from 'node:test';
import assert from 'node:assert/strict';
import { createUploadQueue } from '../src/upload-queue.js';

const signal = () => new AbortController().signal;

test('upload queue runs three, admits forty waiting, and releases in FIFO order', async () => {
  const queue = createUploadQueue();
  const active = await Promise.all(Array.from({ length: 3 }, () => queue.acquire(signal())));
  const order = [];
  const pending = Array.from({ length: 40 }, (_, i) => queue.acquire(signal()).then(release => {
    order.push(i);
    assert.ok(queue.stats.active <= 3);
    release();
  }));
  assert.deepEqual(queue.stats, { active: 3, waiting: 40 });
  await assert.rejects(queue.acquire(signal()), { status: 503 });
  for (const release of active) release();
  await Promise.all(pending);
  assert.deepEqual(order, Array.from({ length: 40 }, (_, i) => i));
  assert.deepEqual(queue.stats, { active: 0, waiting: 0 });
  active[0]();
  assert.equal(queue.stats.active, 0);
});

test('upload queue deadline is ninety seconds and timed out entries cannot claim a later slot', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const queue = createUploadQueue();
  const active = await Promise.all(Array.from({ length: 3 }, () => queue.acquire(signal())));
  const timedOut = assert.rejects(queue.acquire(signal()), { status: 503 });
  t.mock.timers.tick(89_999);
  assert.equal(queue.stats.waiting, 1);
  t.mock.timers.tick(1);
  await timedOut;
  assert.equal(queue.stats.waiting, 0);
  for (const release of active) release();
  assert.equal(queue.stats.active, 0);
});

test('disconnect removes a queued request immediately without consuming the next slot', async () => {
  const queue = createUploadQueue();
  const active = await Promise.all(Array.from({ length: 3 }, () => queue.acquire(signal())));
  const controller = new AbortController();
  const cancelled = assert.rejects(queue.acquire(controller.signal), { status: 400 });
  const next = queue.acquire(signal());
  controller.abort();
  await cancelled;
  assert.equal(queue.stats.waiting, 1);
  active[0]();
  const release = await next;
  assert.deepEqual(queue.stats, { active: 3, waiting: 0 });
  release(); active[1](); active[2]();
  await assert.rejects(queue.acquire(controller.signal), { status: 400 });
  assert.deepEqual(queue.stats, { active: 0, waiting: 0 });
});
