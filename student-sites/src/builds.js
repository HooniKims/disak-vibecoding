// Build queue on the web server. Receiving files and building are separate: the upload request
// ends with 202 as soon as the source is saved, and a bounded FIFO hands jobs to the isolated
// builder (default 1 at a time). Sources wait on disk, not in memory. State is in memory only:
// a restart forgets jobs (status → 404) and deletes waiting sources; published sites are untouched.
import * as fs from 'node:fs/promises';
import path from 'node:path';
import { randomBytes } from 'node:crypto';
import { HttpError } from './validation.js';
import { packBundle, unpackBundle } from './bundle.js';

const MESSAGES = {
  queued: '차례를 기다리고 있어요.',
  installing: '필요한 도구(패키지)를 내려받고 있어요.',
  building: '코드를 웹페이지로 만들고 있어요.',
  publishing: '만든 웹페이지를 주소에 올리고 있어요.',
  done: '다 올렸어요! 주소를 눌러 확인해요.',
  failed: '웹페이지를 만들지 못했어요.',
};
export const FAILURES = {
  install_failed: ['필요한 도구(패키지)를 내려받지 못했어요.', 'package.json에 적힌 패키지 이름과 버전이 맞는지 확인해요.'],
  install_timeout: ['도구(패키지)를 내려받는 시간이 너무 오래 걸려서 멈췄어요.', '패키지 수를 줄이거나 잠시 뒤 다시 올려요.'],
  build_failed: ['코드를 웹페이지로 만드는 중 오류가 났어요.', '아래 자세히 보기의 오류 줄(파일 이름과 줄 번호)을 확인해 고친 뒤 다시 올려요.'],
  build_timeout: ['만드는 시간이 너무 오래 걸려서 멈췄어요.', '내 컴퓨터에서 npm run build가 빨리 끝나는지 확인해요.'],
  no_output: ['만들기는 끝났지만 dist나 build 폴더에 index.html이 없어요.', 'vite.config의 build.outDir을 바꿨다면 dist로 되돌려요.'],
  output_too_large: ['만든 결과물이 너무 커요(20MB·1000개까지).', '큰 그림·영상을 줄여요.'],
  bad_source: ['올린 파일을 빌드 서버로 옮기지 못했어요.', '폴더를 다시 골라 올려요.'],
  builder_error: ['빌드 서버에 문제가 생겼어요.', '잠시 뒤 다시 올려요.'],
  builder_offline: ['빌드 서버에 연결하지 못했어요.', '잠시 뒤 다시 올려요. 계속되면 선생님께 알려요.'],
  bad_output: ['만든 결과물을 웹페이지로 올릴 수 없었어요.', null],
  expired: ['기다리는 시간이 너무 길어서 멈췄어요.', '다시 올려요.'],
  superseded: ['같은 주소로 더 나중에 올린 파일이 있어서 이 작업은 건너뛰었어요.', null],
  restart: ['서버가 다시 시작돼서 작업이 멈췄어요.', '다시 올려요.'],
};
function hintFromLog(code, log) {
  const text = log.join('\n');
  if (code === 'install_failed') {
    if (/E404|404 Not Found/.test(text)) return 'npm에 없는 패키지 이름이 있어요. package.json의 패키지 이름 철자를 확인해요.';
    if (/ERESOLVE|peer dep/i.test(text)) return '패키지 버전끼리 맞지 않아요. 버전을 맞추거나 package-lock.json을 지우고 다시 올려요.';
    if (/ETARGET|No matching version/.test(text)) return '없는 버전이 적혀 있어요. package.json의 버전 숫자를 확인해요.';
  }
  if (code === 'build_failed') {
    if (/error TS\d+/.test(text)) return 'TypeScript 오류가 있어요. 자세히 보기의 파일 이름과 줄 번호를 보고 고쳐요.';
    if (/Could not resolve|Failed to resolve import|Cannot find module/.test(text)) return '불러오는 파일 이름이나 경로가 맞지 않아요. 대소문자까지 똑같은지 확인해요.';
    if (/Missing script/.test(text)) return 'package.json에 build 스크립트가 없어요.';
    if (/heap out of memory|ENOMEM/i.test(text)) return '만드는 데 메모리가 너무 많이 필요해요. 큰 파일을 줄여요.';
  }
  return null;
}
export class Superseded extends Error {}
const clean = line => String(line).replace(/(\/[\w.-]+)*\/work\/[0-9a-f-]{36}/g, '.').slice(0, 300);

export function createBuilds({ dataDir, builderUrl, publish, fetchImpl = globalThis.fetch, now = Date.now,
  concurrency = 1, maxWaiting = 20, waitMs = 15 * 60_000, keepMs = 60 * 60_000, runTimeoutMs = 9 * 60_000,
  limits = { installSeconds: 240, buildSeconds: 180 } } = {}) {
  const dir = path.join(path.resolve(dataDir), '.builds');
  const jobs = new Map();
  const queue = [];
  const generation = new Map(); // slug → latest accepted upload number
  let running = 0, ready;
  const iso = time => new Date(time).toISOString();
  const nextGen = slug => { const value = (generation.get(slug) || 0) + 1; generation.set(slug, value); return value; };
  const sourceOf = job => path.join(dir, `${job.id}.bin`);

  async function init() {
    await fs.rm(dir, { recursive: true, force: true });
    await fs.mkdir(dir, { recursive: true });
  }
  ready = init();

  function set(job, status, extra = {}) {
    const time = now();
    if (status !== job.status) job.phaseStartedAt = time;
    Object.assign(job, { status, message: MESSAGES[status], updatedAt: time }, extra);
    if (status === 'done' || status === 'failed') job.finishedAt = time;
  }
  function fail(job, code, log = []) {
    const [error, hint] = FAILURES[code] || FAILURES.builder_error;
    set(job, 'failed', { error, hint: hintFromLog(code, log) || hint, code, kept: true });
  }
  function view(job) {
    const index = queue.indexOf(job);
    return {
      id: job.id, slug: job.slug, status: job.status, message: job.message,
      position: index >= 0 ? index + 1 : 0, ahead: index >= 0 ? index + running : 0,
      url: job.url ?? null, error: job.error ?? null, hint: job.hint ?? null, kept: Boolean(job.kept),
      log: job.log.slice(-40),
      createdAt: iso(job.createdAt), phaseStartedAt: iso(job.phaseStartedAt), updatedAt: iso(job.updatedAt),
      finishedAt: job.finishedAt ? iso(job.finishedAt) : null,
      limits: { ...limits, waitSeconds: Math.round(waitMs / 1000) },
      ...(job.result || {}),
    };
  }
  function sweep() {
    const time = now();
    for (const job of [...queue]) if (time - job.createdAt > waitMs) { queue.splice(queue.indexOf(job), 1); fail(job, 'expired'); fs.rm(sourceOf(job), { force: true }).catch(() => {}); }
    for (const [id, job] of jobs) if (job.finishedAt && time - job.finishedAt > keepMs) jobs.delete(id);
  }
  const timer = setInterval(sweep, 30_000); timer.unref?.();

  /** A direct (non-build) upload for this slug: older queued builds must not overwrite it later. */
  function supersede(slug) {
    nextGen(slug);
    for (const job of [...queue]) if (job.slug === slug) { queue.splice(queue.indexOf(job), 1); fail(job, 'superseded'); fs.rm(sourceOf(job), { force: true }).catch(() => {}); }
  }

  async function submit({ slug, user, auth, code = false, files, tool }) {
    await ready;
    sweep();
    if (!builderUrl) throw new HttpError(503, '자동 빌드 기능이 아직 준비되지 않았어요. 내 컴퓨터에서 npm run build로 만든 dist 폴더를 올려요.');
    const others = queue.filter(job => job.slug !== slug).length;
    if (others >= maxWaiting) { const error = new HttpError(503, '자동 빌드를 기다리는 친구가 많아요. 30초 뒤 다시 올려요.'); error.retryAfter = 30; throw error; }
    supersede(slug);
    const time = now();
    const job = { id: randomBytes(16).toString('hex'), slug, user, auth, code, tool, gen: generation.get(slug), log: [], createdAt: time, phaseStartedAt: time, updatedAt: time, finishedAt: null };
    job.status = 'queued'; job.message = MESSAGES.queued;
    await fs.writeFile(sourceOf(job), packBundle(files), { mode: 0o600 });
    jobs.set(job.id, job);
    queue.push(job);
    pump();
    return view(job);
  }

  function pump() {
    while (running < concurrency && queue.length) {
      const job = queue.shift();
      running++;
      run(job).catch(() => fail(job, 'builder_error')).finally(() => { running--; fs.rm(sourceOf(job), { force: true }).catch(() => {}); pump(); });
    }
  }

  async function run(job) {
    set(job, 'installing');
    const body = await fs.readFile(sourceOf(job));
    let response;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), runTimeoutMs);
    try {
      try {
        response = await fetchImpl(`${builderUrl}/build`, { method: 'POST', body, signal: controller.signal, redirect: 'error',
          headers: { 'Content-Type': 'application/octet-stream', 'X-Build-Base': encodeURIComponent(`/${job.slug}/`), 'X-Build-Tool': job.tool } });
      } catch { fail(job, 'builder_offline'); return; }
      if (!response.ok || !response.body) { fail(job, response.status === 429 ? 'builder_offline' : 'builder_error'); return; }
      let final, buffer = '';
      const decoder = new TextDecoder();
      const handle = line => {
        if (!line.trim()) return;
        let event; try { event = JSON.parse(line); } catch { return; }
        if (event.phase === 'installing' || event.phase === 'building') set(job, event.phase);
        if (typeof event.log === 'string') { job.log.push(clean(event.log)); if (job.log.length > 200) job.log.splice(0, job.log.length - 200); job.updatedAt = now(); }
        if (event.done) final = event;
      };
      try {
        for await (const chunk of response.body) { buffer += decoder.decode(chunk, { stream: true }); const lines = buffer.split('\n'); buffer = lines.pop(); lines.forEach(handle); }
        handle(buffer);
      } catch { fail(job, controller.signal.aborted ? 'build_timeout' : 'builder_offline'); return; }
      if (!final) { fail(job, 'builder_error'); return; }
      const tail = (final.tail || []).map(clean);
      const recent = new Set(job.log.slice(-80));
      for (const line of tail) if (!recent.has(line)) job.log.push(line);
      if (job.log.length > 200) job.log.splice(0, job.log.length - 200);
      if (!final.ok) { fail(job, final.code, tail.length ? tail : job.log); return; }
      if (generation.get(job.slug) !== job.gen) { fail(job, 'superseded'); return; }
      let files;
      try { files = unpackBundle(Buffer.from(final.output, 'base64')); } catch { fail(job, 'output_too_large'); return; }
      set(job, 'publishing');
      try {
        const result = await publish(job, files);
        set(job, 'done', { url: result.url, kept: false, result: { files: result.files, entry: result.entry, skipped: result.skipped, fixed: result.fixed, missing: result.missing } });
      } catch (error) {
        if (error instanceof Superseded) { fail(job, 'superseded'); return; }
        const known = error instanceof HttpError;
        set(job, 'failed', { error: known ? error.message : FAILURES.bad_output[0], hint: null, code: 'bad_output', kept: true });
      }
    } finally { clearTimeout(timeout); }
  }

  return {
    ready, submit, supersede, view,
    get: id => (typeof id === 'string' && /^[0-9a-f]{32}$/.test(id) ? jobs.get(id) : undefined),
    isCurrent: job => generation.get(job.slug) === job.gen,
    get stats() { return { running, waiting: queue.length }; },
    close: () => clearInterval(timer),
  };
}
