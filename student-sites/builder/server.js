// Isolated build service. It never sees the web server's data, secrets or the Docker socket.
// Each job runs as an unprivileged uid inside a throwaway work folder; every process of that
// uid is killed and the folder removed before the next job starts.
import http from 'node:http';
import { spawn, spawnSync } from 'node:child_process';
import * as fs from 'node:fs/promises';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { lookup } from 'node:dns/promises';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const env = process.env;
const num = (value, fallback) => Number.isFinite(Number(value)) && Number(value) > 0 ? Number(value) : fallback;
export function builderConfig(source = env) {
  return {
    port: num(source.BUILDER_PORT, 8091),
    workDir: source.BUILDER_WORK_DIR || '/work',
    registry: source.BUILDER_REGISTRY || '',
    installTimeoutMs: num(source.BUILDER_INSTALL_TIMEOUT_MS, 240_000),
    buildTimeoutMs: num(source.BUILDER_BUILD_TIMEOUT_MS, 180_000),
    maxBodyBytes: 21 * 1024 * 1024,
    concurrency: num(source.BUILDER_CONCURRENCY, 1),
    heapMb: num(source.BUILDER_HEAP_MB, 1024),
    maxProcs: num(source.BUILDER_MAX_PROCS, 256),
    // Required in the container: build uids may only reach the registry relay (Docker's internal network
    // still lets containers reach the NAS host itself, e.g. DSM). Off only for local development.
    networkGuard: process.getuid?.() === 0 && source.BUILDER_NETWORK_GUARD !== 'off',
    // Root in the container switches every untrusted command to this uid/gid.
    uid: process.getuid?.() === 0 ? num(source.BUILDER_UID, 10001) : null,
    gid: process.getuid?.() === 0 ? num(source.BUILDER_GID, 10001) : null,
  };
}

// Trusted-tool stderr (no student output) shortened for the status log; internal paths are removed by the web server.
const diag = result => String(result.stderr || '').split('\n').map(line => line.trim()).filter(Boolean).slice(-6).map(line => line.slice(0, 200));
const ANSI = /\x1b\[[0-9;?]*[ -/]*[@-~]/g;
function lineSink(dir, emit) {
  let buffer = '', sent = 0, dropped = 0;
  const tail = [];
  const push = raw => {
    const line = raw.replace(ANSI, '').replaceAll(dir, '.').replace(/\r/g, '').slice(0, 300);
    if (!line.trim()) return;
    tail.push(line); if (tail.length > 60) tail.shift();
    if (sent < 400) { sent++; emit({ log: line }); } else dropped++;
  };
  return {
    write(chunk) { buffer += chunk.toString('utf8'); if (buffer.length > 1_000_000) buffer = buffer.slice(-100_000); const lines = buffer.split('\n'); buffer = lines.pop(); lines.forEach(push); },
    end() { if (buffer) push(buffer); buffer = ''; if (dropped) emit({ log: `… 로그 ${dropped}줄은 생략했어요.` }); sent = 0; dropped = 0; },
    tail,
  };
}

export function createBuilder(config = builderConfig()) {
  let active = 0;
  // One uid per concurrent job slot (10001, 10002, …): killing "every process of the uid" only ends that job.
  const free = config.uid === null ? [] : Array.from({ length: config.concurrency }, (_, i) => ({ uid: config.uid + i, gid: config.gid + i }));
  function killAll(as, child) {
    if (as.uid !== undefined) spawnSync('kill', ['-9', '-1'], { ...as, stdio: 'ignore' }); // every process of this job's uid
    else if (child?.pid) { try { process.kill(-child.pid, 'SIGKILL'); } catch {} }
  }
  function run(as, cmd, args, { cwd, envVars, timeoutMs, sink, input }) {
    return new Promise(resolve => {
      // Synology's kernel ignores pids_limit, so cap the build uid's process count here (uid-wide, the uid owns nothing else).
      // libuv changes directory before dropping to the uid, and this root has no DAC override, so the
      // 0700 job folder is entered by the shell after the switch instead.
      if (as.uid !== undefined) { args = ['-c', `cd "$1" && ulimit -u ${config.maxProcs} && shift && exec "$@"`, 'sh', cwd, cmd, ...args]; cmd = '/bin/sh'; cwd = '/'; }
      const child = spawn(cmd, args, { cwd, env: envVars, ...as, detached: true, stdio: [input ? 'pipe' : 'ignore', 'pipe', 'pipe'] });
      const out = [];
      let outBytes = 0, timedOut = false, errText = '';
      const timer = setTimeout(() => { timedOut = true; killAll(as, child); }, timeoutMs);
      child.stdout.on('data', chunk => { if (sink) sink.write(chunk); else { outBytes += chunk.length; if (outBytes <= 22 * 1024 * 1024) out.push(chunk); } });
      child.stderr.on('data', chunk => { if (sink) sink.write(chunk); else if (errText.length < 4000) errText += chunk; });
      if (input) { child.stdin.on('error', () => {}); child.stdin.end(input); }
      child.on('error', error => { clearTimeout(timer); resolve({ code: -1, timedOut, stdout: Buffer.alloc(0), stderr: `spawn ${error.code || 'error'}` }); });
      child.on('close', (code, signal) => { clearTimeout(timer); sink?.end(); resolve({ code, signal, timedOut, stdout: Buffer.concat(out), stderr: errText }); });
    });
  }

  // Container firewall: loopback (Docker DNS), replies to the web server, and the relay's current address only.
  let guardedFor;
  async function networkGuard() {
    if (!config.networkGuard) return null;
    const relay = config.registry ? new URL(config.registry) : null;
    let address = null;
    if (relay) { try { address = (await lookup(relay.hostname, { family: 4 })).address; } catch { return '레지스트리 주소를 찾지 못했어요.'; } }
    if (guardedFor === address) return null; // rules already in place; only rebuilt if the relay moved
    const xt = { PATH: env.PATH || '/usr/sbin:/usr/bin:/sbin:/bin', XTABLES_LOCKFILE: '/tmp/xtables.lock' }; // root filesystem is read-only
    const tried = [];
    const tool = ['iptables-legacy', 'iptables', 'iptables-nft'].find(name => {
      const r = spawnSync(name, ['-w', '-L', 'OUTPUT', '-n'], { encoding: 'utf8', env: xt });
      tried.push(`${name}:${r.status ?? r.error?.code}:${String(r.stderr || '').trim().split('\n').at(-1).slice(0, 120)}`);
      return r.status === 0;
    });
    if (!tool) return `iptables를 쓸 수 없어요. (${tried.join(' / ')})`;
    const ipt = (...a) => spawnSync(tool, ['-w', ...a], { stdio: 'ignore', env: xt }).status === 0;
    ipt('-N', 'BUILDGUARD');
    if (!ipt('-F', 'BUILDGUARD')) return '방화벽 규칙을 비우지 못했어요.';
    if (!ipt('-C', 'OUTPUT', '-j', 'BUILDGUARD') && !ipt('-I', 'OUTPUT', '1', '-j', 'BUILDGUARD')) return '방화벽 규칙을 연결하지 못했어요.';
    // Synology's kernel has neither the owner match nor REJECT, so the rule covers the whole container:
    // the supervisor only answers the web server (source port) and every build process only needs the relay.
    const port = String(config.port);
    const ok = ipt('-A', 'BUILDGUARD', '-o', 'lo', '-j', 'ACCEPT') &&
      ipt('-A', 'BUILDGUARD', '-d', '127.0.0.0/8', '-j', 'ACCEPT') &&
      ipt('-A', 'BUILDGUARD', '-p', 'tcp', '--sport', port, '-j', 'ACCEPT') &&
      (!address || ipt('-A', 'BUILDGUARD', '-d', address, '-p', 'tcp', '--dport', relay.port || '80', '-j', 'ACCEPT')) &&
      ipt('-A', 'BUILDGUARD', '-j', 'DROP');
    if (!ok) return '빌드 네트워크 차단 규칙을 만들지 못했어요.';
    const v6 = tool.replace('iptables', 'ip6tables');
    const ip6 = (...a) => spawnSync(v6, ['-w', ...a], { stdio: 'ignore', env: xt }).status === 0;
    if (spawnSync(v6, ['-L', '-n'], { stdio: 'ignore', env: xt }).status === 0) {
      ip6('-N', 'BUILDGUARD'); ip6('-F', 'BUILDGUARD');
      if (!ip6('-C', 'OUTPUT', '-j', 'BUILDGUARD')) ip6('-I', 'OUTPUT', '1', '-j', 'BUILDGUARD');
      if (!(ip6('-A', 'BUILDGUARD', '-o', 'lo', '-j', 'ACCEPT') && ip6('-A', 'BUILDGUARD', '-p', 'tcp', '--sport', port, '-j', 'ACCEPT') && ip6('-A', 'BUILDGUARD', '-j', 'DROP')))
        return 'IPv6 차단 규칙을 만들지 못했어요.';
    }
    guardedFor = address;
    return null;
  }

  async function build(bundle, options, emit) {
    if (config.uid === null) return buildAs({}, bundle, options, emit);
    // Fail closed: no build runs unless the network guard is in place (re-applied per job, relay IP may change).
    const guardError = await networkGuard();
    if (guardError) return { ok: false, code: 'builder_error', log: [`빌드 보호 설정 실패: ${guardError}`] };
    const slot = free.shift();
    if (!slot) return { ok: false, code: 'builder_error', log: ['빌드 자리가 없어요.'] };
    try { return await buildAs(slot, bundle, options, emit); } finally { free.push(slot); }
  }
  async function buildAs(as, bundle, { base, tool }, emit) {
    const run_ = (...a) => run(as, ...a);
    const kill = () => killAll(as);
    const id = randomUUID();
    const dir = path.join(config.workDir, id);
    await fs.mkdir(dir, { mode: 0o700 });
    if (as.uid !== undefined) await fs.chown(dir, as.uid, as.gid);
    const home = path.join(dir, '.home');
    const tmp = path.join(dir, '.tmp');
    const envVars = {
      PATH: env.PATH || '/usr/local/bin:/usr/bin:/bin', HOME: home, TMPDIR: tmp, CI: '1', NODE_ENV: 'production',
      npm_config_cache: path.join(dir, '.npm-cache'), npm_config_update_notifier: 'false', npm_config_fund: 'false', npm_config_audit: 'false',
      npm_config_include: 'dev', BROWSERSLIST_IGNORE_OLD_DATA: '1', NEXT_TELEMETRY_DISABLED: '1',
      ...(config.registry ? { npm_config_registry: config.registry } : {}),
    };
    const project = path.join(dir, 'app');
    const tools = { cwd: dir, envVars, timeoutMs: 60_000 };
    try {
      if (as.uid !== undefined) {
        const made = await run_('mkdir', ['-p', home, tmp], tools);
        if (made.code !== 0) return { ok: false, code: 'builder_error', log: [`작업 폴더 준비 실패(${made.code ?? made.signal})`, ...diag(made)] };
      }
      else { await fs.mkdir(home); await fs.mkdir(tmp); }
      const extracted = await run_(process.execPath, [path.join(here, 'extract.js'), project], { ...tools, input: bundle });
      if (extracted.code !== 0) return { ok: false, code: 'bad_source', log: [`원본 풀기 실패(${extracted.code ?? extracted.signal})`, ...diag(extracted)] };

      const pkg = JSON.parse(await readAsBuilder(as, path.join(project, 'package.json'), tools));
      const sink = lineSink(dir, emit);
      emit({ phase: 'installing' });
      const lock = await readAsBuilder(as, path.join(project, 'package-lock.json'), tools).then(() => true, () => false);
      const installArgs = ['--ignore-scripts', '--no-audit', '--no-fund', '--include=dev', '--loglevel=error'];
      let install = await run_('npm', [lock ? 'ci' : 'install', ...installArgs], { cwd: project, envVars, timeoutMs: config.installTimeoutMs, sink });
      if (install.code !== 0 && lock && !install.timedOut) {
        emit({ log: 'package-lock.json이 맞지 않아 npm install로 다시 설치해요.' });
        install = await run_('npm', ['install', ...installArgs], { cwd: project, envVars, timeoutMs: config.installTimeoutMs, sink });
      }
      kill();
      if (install.timedOut) return { ok: false, code: 'install_timeout', log: sink.tail };
      if (install.code !== 0) return { ok: false, code: 'install_failed', log: sink.tail };

      emit({ phase: 'building' });
      const script = String(pkg?.scripts?.build || '');
      const args = ['run', 'build'];
      const last = script.split(/&&|;|\|\|/).at(-1) || '';
      if (tool === 'vite' && /\bvite\s+build\b/.test(last) && !/--base\b/.test(last)) args.push('--', `--base=${base}`);
      const buildEnv = { ...envVars, NODE_OPTIONS: `--max-old-space-size=${config.heapMb}`, BASE_URL: base, PUBLIC_URL: base.replace(/\/$/, ''), GENERATE_SOURCEMAP: 'false' };
      const built = await run_('npm', args, { cwd: project, envVars: buildEnv, timeoutMs: config.buildTimeoutMs, sink });
      kill();
      if (built.timedOut) return { ok: false, code: 'build_timeout', log: sink.tail };
      if (built.code !== 0) return { ok: false, code: 'build_failed', log: sink.tail };

      emit({ phase: 'packing' });
      const candidates = tool === 'cra' ? ['build', 'dist'] : ['dist', 'build', 'out'];
      const packed = await run_(process.execPath, [path.join(here, 'pack.js'), project, ...candidates], tools);
      if (packed.code === 3) return { ok: false, code: 'output_too_large', log: sink.tail };
      if (packed.code !== 0 || !packed.stdout.length) return { ok: false, code: 'no_output', log: sink.tail };
      return { ok: true, output: packed.stdout, log: sink.tail };
    } finally {
      kill();
      if (as.uid !== undefined) await run_('rm', ['-rf', dir], tools).catch(() => {});
      await fs.rm(dir, { recursive: true, force: true }).catch(() => {});
    }
  }
  // The root supervisor has no DAC override, so it reads the builder's files through the builder uid.
  async function readAsBuilder(as, file, tools) {
    if (as.uid === undefined) return fs.readFile(file, 'utf8');
    const result = await run(as, 'cat', [file], tools);
    if (result.code !== 0) throw new Error('read');
    return result.stdout.toString('utf8');
  }

  const server = http.createServer(async (request, response) => {
    if (request.method === 'GET' && request.url === '/health') { response.writeHead(200).end('ok'); return; }
    if (request.method !== 'POST' || request.url !== '/build') { response.writeHead(404).end(); return; }
    if (active >= config.concurrency) { response.writeHead(429).end(); request.resume(); return; }
    active++;
    try {
      const chunks = []; let size = 0;
      for await (const chunk of request) { size += chunk.length; if (size > config.maxBodyBytes) { response.writeHead(413).end(); return; } chunks.push(chunk); }
      let base;
      try { base = decodeURIComponent(String(request.headers['x-build-base'] || '/')); } catch { base = '/'; }
      if (!/^\/[^\s?#\\]*\/$/.test(base) || base.includes('..')) { response.writeHead(400).end(); return; }
      const tool = String(request.headers['x-build-tool'] || 'other');
      const encodedBase = base.split('/').map(part => encodeURIComponent(part)).join('/');
      response.writeHead(200, { 'Content-Type': 'application/x-ndjson' });
      const emit = event => { if (!response.destroyed) response.write(JSON.stringify(event) + '\n'); };
      let result;
      try { result = await build(Buffer.concat(chunks), { base: encodedBase, tool }, emit); }
      catch { result = { ok: false, code: 'builder_error' }; }
      emit({ done: true, ok: result.ok, code: result.code, tail: result.log || [], output: result.ok ? result.output.toString('base64') : undefined });
      response.end();
    } finally { active--; }
  });
  server.requestTimeout = 0;
  return { server, build };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const config = builderConfig();
  await fs.mkdir(config.workDir, { recursive: true });
  for (const entry of await fs.readdir(config.workDir)) await fs.rm(path.join(config.workDir, entry), { recursive: true, force: true }).catch(() => {});
  const { server } = createBuilder(config);
  server.listen(config.port, '0.0.0.0', () => console.log(`builder listening on ${config.port}`));
  for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, () => process.exit(0));
}
