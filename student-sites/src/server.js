import {createSharedDb,readDbBody,dbKey} from './shared-db.js';
import {readFile} from 'node:fs/promises';
import {isIP} from 'node:net';
import http from 'node:http';
import {createCodeAuth,codeSlug} from './code-upload.js';
import * as pages from './upload-page.js';
import { newEditKey, keyOwner } from './site-keys.js';
import { createAdminAuth, clientIp } from './admin-auth.js';
import path from 'node:path';
import { createHash, timingSafeEqual } from 'node:crypto';
import { pipeline } from 'node:stream/promises';
import { createStore } from './store.js';
import { readMultipart } from './multipart.js';
import { createUploadQueue } from './upload-queue.js';
import { createZip } from './zip.js';
import { prepareUpload } from './site-fix.js';
import { notifySitePublished } from './site-notify.js';
import { HttpError, MIME, MAX_REQUEST_BYTES, validateSlug, safePath, classifyFiles } from './validation.js';
import { createBuilds, Superseded } from './builds.js';
import { detectProject } from './project-detect.js';

export const DEFAULT_ORIGINS = 'https://hy.alluser.kr,http://localhost:5173';
const corsPaths = new Set(['/_api/upload', '/_api/me', '/_api/check']);
const dbScript=await readFile(new URL('./db-client.js',import.meta.url),'utf8');
const escapeHtml = value => String(value).replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));

const PAGE_CSP = "default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'";
const fallbackHome = '<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>내 웹페이지 올리기</title><link rel="stylesheet" href="/upload/style.css"></head><body><main><h1>내 웹페이지를 올려요</h1><p><a href="/upload">내 웹페이지 올리기</a></p></main></body></html>';
const STATIC_PAGES = {
  '/': () => ['text/html; charset=utf-8', pages.homePage ?? fallbackHome],
  '/upload': () => ['text/html; charset=utf-8', pages.uploadPage], '/upload/': () => ['text/html; charset=utf-8', pages.uploadPage],
  '/upload/app.js': () => ['text/javascript; charset=utf-8', pages.uploadScript], '/upload/style.css': () => ['text/css; charset=utf-8', pages.uploadStyle],
  '/admin': () => ['text/html; charset=utf-8', pages.adminPage], '/admin/': () => ['text/html; charset=utf-8', pages.adminPage],
  '/admin/app.js': () => ['text/javascript; charset=utf-8', pages.adminScript], '/admin/style.css': () => ['text/css; charset=utf-8', pages.adminStyle],
};
async function readJson(request, limit = 4096) {
  let text = '';
  for await (const chunk of request) { text += chunk; if (Buffer.byteLength(text) > limit) throw new HttpError(413, '요청이 너무 커요.'); }
  try { return JSON.parse(text); } catch { throw new HttpError(400, '요청 내용을 확인해요.'); }
}

export function loadConfig(env = process.env) {
  const { SUPABASE_URL, SUPABASE_ANON_KEY, ADMIN_TOKEN } = env;
  if (!SUPABASE_URL || !SUPABASE_ANON_KEY || !ADMIN_TOKEN ||
      SUPABASE_ANON_KEY.startsWith('replace-') || ADMIN_TOKEN.startsWith('replace-')) {
    throw new Error('필수 환경 변수를 .env에 설정해요.');
  }
  let base;
  let allowedOrigins;
  try {
    base = new URL(SUPABASE_URL);
    if (base.protocol !== 'https:' || base.username || base.password || base.search || base.hash || base.pathname !== '/') throw new Error();
    allowedOrigins = (env.ALLOWED_ORIGINS ?? DEFAULT_ORIGINS).split(',').map(value => value.trim()).filter(Boolean);
    for (const origin of allowedOrigins) {
      const parsed = new URL(origin);
      if (!['http:', 'https:'].includes(parsed.protocol) || parsed.origin !== origin || parsed.username || parsed.password) throw new Error();
    }
  } catch { throw new Error('SUPABASE_URL과 ALLOWED_ORIGINS의 주소 형식을 확인해요.'); }
  let builderUrl;
  if (env.BUILDER_URL) {
    try { const parsed = new URL(env.BUILDER_URL); if (!['http:', 'https:'].includes(parsed.protocol)) throw Error(); builderUrl = parsed.origin; }
    catch { throw new Error('BUILDER_URL 주소 형식을 확인해요.'); }
  }
  const positive = (value, fallback, max) => Number.isInteger(Number(value)) && Number(value) > 0 ? Math.min(Number(value), max) : fallback;
  const build = { builderUrl, concurrency: positive(env.BUILD_CONCURRENCY, 1, 4), maxWaiting: positive(env.BUILD_MAX_WAITING, 20, 100), waitMs: positive(env.BUILD_WAIT_SECONDS, 900, 3600) * 1000 };
  return { supabaseUrl: base.origin, anonKey: SUPABASE_ANON_KEY, adminToken: ADMIN_TOKEN, allowedOrigins, uploadCode: typeof env.UPLOAD_CODE === 'string' && env.UPLOAD_CODE.length ? env.UPLOAD_CODE : undefined, build };
}

function json(response, status, value) {
  response.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  response.end(JSON.stringify(value));
}
function page(title, body) {
  return `<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${escapeHtml(title)}</title><style>
  *{box-sizing:border-box}body{margin:0;background:#f7faf5;color:#243428;font-family:system-ui,sans-serif;line-height:1.65}main{max-width:960px;margin:auto;padding:64px 24px}h1{font-size:clamp(2rem,5vw,3rem);line-height:1.25;margin:8px 0 20px}p{color:#526452}.label{color:#356c42;font-weight:700}ul{list-style:none;padding:0;display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:18px}li{padding:24px;background:white;border:1px solid #dce6d8;border-radius:16px}a{color:#205c36;text-underline-offset:4px;overflow-wrap:anywhere}a:focus-visible{outline:3px solid #237642;outline-offset:5px}h2{margin:0 0 8px;font-size:1.25rem}.get{display:inline-block;margin-top:10px;font-size:.9rem}time{display:block;font-size:.875rem;color:#526452;margin-top:16px}
  </style></head><body><main>${body}</main></body></html>`;
}
function html(response, status, content, head = false) {
  response.writeHead(status, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-cache',
    'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; frame-ancestors 'none'" });
  response.end(head ? undefined : content);
}
function notFound(response, head) {
  html(response, 404, page('페이지를 찾지 못했어요', '<h1>페이지를 찾지 못했어요.</h1><p>주소 이름을 확인하거나 친구들의 페이지를 둘러봐요.</p><a href="/">첫 화면으로 가요</a>'), head);
}

export async function createApp({ dataDir, config, fetchImpl = globalThis.fetch, now = Date.now, uploadQueue = createUploadQueue() }) {
  const store = await createStore(dataDir, { guardError: () => new Superseded() });
  const builds = createBuilds({ dataDir, fetchImpl, now, ...(config.build || {}), publish: async (job, output) => {
    let classified;
    try { classified = classifyFiles(output); }
    catch (error) { throw error instanceof HttpError ? new HttpError(400, `만든 결과물을 올릴 수 없어요: ${error.message}`) : error; }
    const result = await store.publish(job.slug, job.user, classified.files, { spa: true, guard: () => builds.isCurrent(job) });
    void notifySitePublished({ slug: job.slug, url: result.url, files: classified.files, studentId: job.user?.studentId ?? null }, { uploadCode: config.uploadCode, fetchImpl, now });
    return { ...result, files: classified.files.length, entry: classified.entry, skipped: classified.skipped, fixed: ['package.json의 build 스크립트로 직접 만들어서 올렸어요.'], missing: [] };
  } });
  await builds.ready;
  const sharedDb=await createSharedDb(dataDir),dbAttempts=new Map();
  // 11/14: 선생님 요청으로 함께 쓰는 저장소를 껐어요. SHARED_DB=1일 때만 열려요.
  const dbOn=process.env.SHARED_DB==='1';
  function dbRate(request,response){const peer=request.socket.remoteAddress||'unknown',real=request.headers['x-real-ip'];const trusted=/^(::ffff:)?(127\.|192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.)/.test(peer)||peer==='::1';const ip=trusted&&typeof real==='string'&&isIP(real)?real:peer,time=now();for(const [key,r] of dbAttempts)if(time-r.at>=60000)dbAttempts.delete(key);const r=dbAttempts.get(ip);if((r?.count||0)>=240||!r&&dbAttempts.size>=10000){response.setHeader('Retry-After','60');throw new HttpError(429,'요청이 많아요. 1분 뒤 다시 해요.')}dbAttempts.set(ip,{at:r?.at??time,count:(r?.count||0)+1})}
  function admin(request){const digest=value=>createHash('sha256').update(value).digest();if(!timingSafeEqual(digest(String(request.headers['x-admin-token']||'')),digest(config.adminToken)))throw new HttpError(401,'관리자 인증을 확인해요.')}
  const attempts = new Map(), keyAttempts = new Map();
  const adminAuth = createAdminAuth({ dataDir, now });
  // Code uploads: the edit key (X-Edit-Key) proves ownership of an existing address; never taken from the URL.
  const codeUser = request => ({ code: true, key: keyOwner(request.headers['x-edit-key']) });
  function keyRate(request, response) {
    const time = now(), ip = clientIp(request);
    for (const [key, value] of keyAttempts) if (time - value.at >= 60_000) keyAttempts.delete(key);
    const record = keyAttempts.get(ip);
    if ((record?.count || 0) >= 30 || (!record && keyAttempts.size >= 10000)) { response.setHeader('Retry-After', '60'); throw new HttpError(429, '요청이 많아요. 1분 뒤 다시 해요.'); }
    keyAttempts.set(ip, { at: record?.at ?? time, count: (record?.count || 0) + 1 });
  }
  const codeAuth=createCodeAuth(config.uploadCode,now);
  const allowedOrigins = new Set(config.allowedOrigins);
  let nextSweep = 0;
  async function authenticate(request) {
    const match = /^Bearer ([^\s]+)$/i.exec(request.headers.authorization ?? '');
    if (!match) throw new HttpError(401, '수업 화면에 로그인한 뒤 다시 올려요.');
    let response;
    try {
      response = await fetchImpl(`${config.supabaseUrl}/auth/v1/user`, {
        headers: { Authorization: `Bearer ${match[1]}`, apikey: config.anonKey },
        signal: AbortSignal.timeout(5000), redirect: 'error',
      });
    } catch { throw new HttpError(503, '지금은 로그인을 확인할 수 없어요. 잠시 뒤 다시 해요.'); }
    if ([401, 403].includes(response.status)) throw new HttpError(401, '로그인이 만료됐어요. 수업 화면에서 다시 로그인해요.');
    if (!response.ok) throw new HttpError(503, '지금은 로그인을 확인할 수 없어요. 잠시 뒤 다시 해요.');
    let user;
    try { user = await response.json(); }
    catch { throw new HttpError(503, '지금은 로그인을 확인할 수 없어요. 잠시 뒤 다시 해요.'); }
    if (!user || typeof user.id !== 'string' || !user.id) throw new HttpError(401, '수업 화면에서 다시 로그인해요.');
    const lookup = async (table, params) => {
      let result;
      try {
        result = await fetchImpl(`${config.supabaseUrl}/rest/v1/${table}?${new URLSearchParams(params)}`, {
          headers: { Authorization: `Bearer ${match[1]}`, apikey: config.anonKey },
          signal: AbortSignal.timeout(5000), redirect: 'error',
        });
        if (!result.ok) throw Error();
        const rows = await result.json();
        if (!Array.isArray(rows) || rows.length > 1) throw Error();
        return rows[0];
      } catch { throw new HttpError(503, '지금은 로그인을 확인할 수 없어요. 잠시 뒤 다시 해요.'); }
    };
    const session = await lookup('v3_sessions', { select: 'student_id', user_id: `eq.${user.id}` });
    // Old user.id owners remain usable by their original authenticated session.
    if (!session) return { key: user.id, legacy: user.id, student: false };
    if (typeof session.student_id !== 'string' || !session.student_id || session.student_id.includes(':')) throw new HttpError(403, '수업 화면에서 다시 로그인해요.');
    const student = await lookup('v3_students', { select: 'id,class_id,name,team', id: `eq.${session.student_id}` });
    if (!student || student.id !== session.student_id || typeof student.class_id !== 'string' || !student.class_id || student.class_id.includes(':') || typeof student.name !== 'string') throw new HttpError(403, '수업 화면에서 다시 로그인해요.');
    return { key: `${student.class_id}:${student.id}`, legacy: user.id, student: true, studentId: student.id, classId: student.class_id, team: student.team, teamOf: async id => (await lookup('v3_students', { select: 'id,team', id: `eq.${id}` }))?.team };
  }
  // 11/14: 같은 팀 친구가 올린 주소에는 다시 올릴 수 있어요. 다른 팀 주소는 막아요.
  async function addMates(user, slug) {
    if (!user || typeof user !== 'object' || !user.student || !user.teamOf || !Number.isInteger(user.team)) return;
    const owner = await store.ownerOf(slug);
    if (typeof owner !== 'string' || owner === user.key || !owner.startsWith(`${user.classId}:`)) return;
    try { if (await user.teamOf(owner.slice(user.classId.length + 1)) === user.team) user.mates = [owner]; } catch {}
  }
  function rateLimit(user, response) {
    const time = now();
    if (time >= nextSweep) {
      for (const [key, entry] of attempts) if (time - entry.start >= 60_000) attempts.delete(key);
      nextSweep = time + 60_000;
    }
    let entry = attempts.get(user);
    if (!entry || time - entry.start >= 60_000) {
      entry = { start: time, count: 0 };
      attempts.set(user, entry);
    }
    if (++entry.count > 10) {
      response.setHeader('Retry-After', Math.ceil((60_000 - (time - entry.start)) / 1000));
      throw new HttpError(429, '잠깐 쉬었다가 올려요. 1분에 10번까지 올릴 수 있어요.');
    }
  }
  async function handler(request, response) {
    response.setHeader('X-Content-Type-Options', 'nosniff');
    response.setHeader('Referrer-Policy', 'no-referrer');
    const rawPath = request.url.split('?')[0];
    try {
      const url = new URL(request.url, 'http://student-sites.local');
      if(dbOn&&rawPath==='/_db.js'&&['GET','HEAD'].includes(request.method)){response.writeHead(200,{'Content-Type':'text/javascript; charset=utf-8','Cache-Control':'no-store','Access-Control-Allow-Origin':'*'});response.end(request.method==='HEAD'?undefined:dbScript);return}
      if(rawPath==='/_api/db-admin'||rawPath.startsWith('/_api/db-admin/')){admin(request);if(rawPath==='/_api/db-admin'&&request.method==='GET'){json(response,200,await sharedDb.list());return}if(request.method==='DELETE'&&rawPath.startsWith('/_api/db-admin/')){let slug;try{slug=decodeURIComponent(rawPath.slice('/_api/db-admin/'.length))}catch{throw new HttpError(400,'주소 이름을 확인해요.')}await sharedDb.clear(slug);json(response,200,{ok:true});return}throw new HttpError(405,'요청 방법을 확인해요.')}
      if(dbOn&&(rawPath==='/_api/db'||rawPath.startsWith('/_api/db/'))){
       response.setHeader('Access-Control-Allow-Origin','*');response.setHeader('Access-Control-Allow-Methods','GET, PUT, POST, PATCH, DELETE, OPTIONS');response.setHeader('Access-Control-Allow-Headers','Content-Type');response.setHeader('Access-Control-Expose-Headers','Retry-After');dbRate(request,response);
       if(request.method==='OPTIONS'){json(response,200,{ok:true});return}
       let parts;try{parts=rawPath.slice('/_api/db/'.length).split('/').map(decodeURIComponent)}catch{throw new HttpError(400,'저장소 주소를 확인해요.')}
       if(parts.length>3||!parts[0]||parts.some(x=>!x))throw new HttpError(400,'저장소 주소를 확인해요.');const [rawSlug,key,id]=parts,slug=validateSlug(rawSlug);if(key!==undefined)dbKey(key);
       if(request.method==='GET'&&id===undefined){json(response,200,await sharedDb.get(slug,key));return}
       if(key===undefined||!['PUT','POST','PATCH','DELETE'].includes(request.method)||request.method==='PATCH'&&id===undefined||['PUT','POST'].includes(request.method)&&id!==undefined)throw new HttpError(405,'요청 방법을 확인해요.');
       const value=['PUT','POST','PATCH'].includes(request.method)?await readDbBody(request):undefined;json(response,200,await sharedDb.mutate(slug,key,request.method,value,id));return;
      }
      const buildPath = rawPath.startsWith('/_api/builds/');
      if (corsPaths.has(rawPath) || buildPath) {
        response.setHeader('Vary', 'Origin');
        const origin = request.headers.origin;
        // The /upload page polls build status from its own origin; that is not a cross-site request.
        const sameOrigin = buildPath && origin && [`https://${request.headers.host}`, `http://${request.headers.host}`].includes(origin);
        if (origin && !sameOrigin && !allowedOrigins.has(origin)) throw new HttpError(403, '수업 화면에서 페이지를 올려요.');
        if (origin) response.setHeader('Access-Control-Allow-Origin', origin);
        if (origin) response.setHeader('Access-Control-Expose-Headers', 'Retry-After');
        if (request.method === 'OPTIONS') {
          const method = rawPath === '/_api/upload' ? 'POST' : 'GET';
          const requested = (request.headers['access-control-request-headers'] ?? '').toLowerCase().split(',').map(value => value.trim()).filter(Boolean);
          if (request.headers['access-control-request-method'] !== method || requested.some(value => !['authorization', 'content-type'].includes(value))) {
            throw new HttpError(403, '수업 화면에서 다시 시도해요.');
          }
          response.writeHead(204, { 'Access-Control-Allow-Methods': method, 'Access-Control-Allow-Headers': 'Authorization, Content-Type', 'Access-Control-Max-Age': '600' });
          response.end(); return;
        }
      }
      if (Object.hasOwn(STATIC_PAGES, rawPath) && ['GET','HEAD'].includes(request.method)) {
        const [type, content] = STATIC_PAGES[rawPath]();
        if (typeof content !== 'string') { notFound(response, request.method === 'HEAD'); return; }
        // Pages carry no data: the home page lists no sites, and /admin loads everything through signed-in APIs.
        response.writeHead(200,{'Content-Type':type,'Cache-Control':'no-store','Content-Security-Policy':PAGE_CSP});
        response.end(request.method==='HEAD'?undefined:content);return;
      }
      if(rawPath==='/_api/code-check'&&request.method==='POST'){
        codeAuth(request,response);
        const body=await readJson(request,1024);
        const slug=codeSlug(body?.slug);
        json(response,200,await store.codeStatus(slug,codeUser(request)));return;
      }
      if (rawPath === '/_api/my-sites' && request.method === 'POST') {
        const origin = request.headers.origin;
        if (request.headers['sec-fetch-site'] === 'cross-site' || origin && ![`https://${request.headers.host}`, `http://${request.headers.host}`].includes(origin)) throw new HttpError(403, '업로드 화면에서 다시 해요.');
        keyRate(request, response);
        const body = await readJson(request, 4096);
        if (!Array.isArray(body?.keys) || body.keys.length > 20) throw new HttpError(400, '수정 키는 20개까지 확인할 수 있어요.');
        const hashes = body.keys.map(keyOwner);
        const sites = await store.sitesForKeys(hashes);
        const found = new Set(sites.map(site => site.key));
        json(response, 200, { sites, unknown: hashes.map((_, index) => index).filter(index => !found.has(index)) }); return;
      }
      if (rawPath === '/_api/admin' || rawPath.startsWith('/_api/admin/')) {
        const route = rawPath.slice('/_api/admin'.length);
        if (route === '/session' && request.method === 'GET') { json(response, 200, await adminAuth.status(request)); return; }
        if (route === '/login' && request.method === 'POST') { const body = await readJson(request, 1024); json(response, 200, await adminAuth.login(request, response, body?.password)); return; }
        if (route === '/logout' && request.method === 'POST') { await adminAuth.logout(request, response); response.writeHead(204, { 'Cache-Control': 'no-store' }); response.end(); return; }
        if (route === '/password' && request.method === 'POST') {
          await adminAuth.require(request, { mutate: true });
          const body = await readJson(request, 1024);
          await adminAuth.changePassword(request, response, body?.current, body?.next);
          response.writeHead(204, { 'Cache-Control': 'no-store' }); response.end(); return;
        }
        if (route === '/sites' && request.method === 'GET') { await adminAuth.require(request); json(response, 200, { sites: await store.list() }); return; }
        const site = /^\/sites\/([^/]+)(\/key)?$/.exec(route);
        if (site) {
          let slug;
          try { slug = validateSlug(decodeURIComponent(site[1])); } catch { throw new HttpError(400, '주소 이름을 확인해요.'); }
          if (site[2] && request.method === 'POST') {
            await adminAuth.require(request, { mutate: true });
            const editKey = newEditKey();
            await store.setKey(slug, keyOwner(editKey));
            builds.supersede(slug); // a queued build under the old key must not publish
            json(response, 200, { slug, editKey }); return;
          }
          if (!site[2] && request.method === 'DELETE') {
            await adminAuth.require(request, { mutate: true });
            builds.supersede(slug);
            await store.remove(slug); await sharedDb.clear(slug);
            response.writeHead(204, { 'Cache-Control': 'no-store' }); response.end(); return;
          }
        }
        throw new HttpError(404, '요청 주소와 방법을 확인해요.');
      }
      if (buildPath && ['GET', 'HEAD'].includes(request.method)) {
        // Only the uploader may read a job: same upload code, or the same signed-in student. Others get 404.
        const job = builds.get(rawPath.slice('/_api/builds/'.length));
        const missingJob = () => new HttpError(404, '작업 기록이 없어요. 서버가 다시 시작됐거나 오래된 작업이에요. 다시 올려요.');
        if (!job) throw missingJob();
        if (job.code) { if (!job.auth || keyOwner(request.headers['x-edit-key']) !== job.auth) throw missingJob(); }
        else if ((await authenticate(request)).key !== job.auth) throw missingJob();
        json(response, 200, builds.view(job)); return;
      }
      if (rawPath === '/_api/me' && request.method === 'GET') {
        json(response, 200, await store.me(await authenticate(request))); return;
      }
      if (rawPath === '/_api/check' && request.method === 'GET') {
        const slug = validateSlug(url.searchParams.get('slug'));
        const user = request.headers.authorization ? await authenticate(request) : undefined;
        await addMates(user, slug);
        json(response, 200, { available: await store.available(slug, user) }); return;
      }
      if (['/_api/upload','/_api/code-upload'].includes(rawPath) && request.method === 'POST') {
        const disconnected = new AbortController();
        const abort = () => disconnected.abort();
        request.once('aborted', abort);
        request.once('error', abort);
        response.once('close', abort);
        let release;
        try {
          const codeMode=rawPath==='/_api/code-upload';
          if(codeMode)codeAuth(request,response);
          // A new address gets this key; it is only returned if the upload actually creates the address.
          const editKey=codeMode?newEditKey():null;
          const user=codeMode?{...codeUser(request),fresh:keyOwner(editKey)}:await authenticate(request);
          if(!codeMode)rateLimit(user.key,response);
          if (Number(request.headers['content-length']) > MAX_REQUEST_BYTES) throw new HttpError(413, '파일 전체 크기는 20MB까지예요. 큰 파일의 크기를 줄여요.');
          if (request.destroyed || response.destroyed) abort();
          release = await uploadQueue.acquire(disconnected.signal);
          if (disconnected.signal.aborted) throw new HttpError(400, '업로드 연결이 끊겼어요. 다시 올려요.');
          const upload = await readMultipart(request);
          const slug = codeMode?codeSlug(upload.slug):validateSlug(upload.slug);
          if(!codeMode)await addMates(user, slug);
          const owner = await store.checkOwner(slug, user);
          const created = codeMode && owner === user.fresh ? { editKey } : {};
          const project = detectProject(upload.files);
          if (project?.kind === 'build') {
            // Ownership is checked again when the build publishes (another upload or a teacher key reset may win first).
            const job = await builds.submit({ slug, user, auth: codeMode ? owner : user.key, code: codeMode, files: project.files, tool: project.tool });
            json(response, 202, { slug, ...created, build: { id: job.id, status: job.status, position: job.position, ahead: job.ahead, statusUrl: `/_api/builds/${job.id}` } });
            return;
          }
          // A direct upload is newer than any build still waiting for this address.
          builds.supersede(slug);
          const prepared = await prepareUpload(project?.kind === 'prebuilt' ? project.files : upload.files, slug, {uploadCode:config.uploadCode,fetchImpl,signal:disconnected.signal});
          if (project?.kind === 'prebuilt') prepared.fixed = [`이미 만들어 둔 ${project.dir.replace(/\/$/, '')} 폴더를 그대로 올렸어요.`, ...prepared.fixed].slice(0, 12);
          const { files, entry, skipped, fixed, missing } = prepared;
          const result=await store.publish(slug,user,files);
          const made=codeMode&&await store.ownerOf(slug)===user.fresh?{editKey}:{};
          json(response,200,{...result,slug,...made,files:files.length,entry,skipped,fixed,missing});
          void notifySitePublished({slug,url:result.url,files,studentId:codeMode?null:user.studentId??null}, {uploadCode:config.uploadCode,fetchImpl,now});
        } finally {
          release?.();
          request.off('aborted', abort);
          request.off('error', abort);
          response.off('close', abort);
        }
        return;
      }
      if (rawPath.startsWith('/_api/download/') && ['GET', 'HEAD'].includes(request.method)) {
        let slug;
        try { slug = validateSlug(decodeURIComponent(rawPath.slice('/_api/download/'.length))); }
        catch { throw new HttpError(400, '주소 이름을 확인해요.'); }
        const files = await store.files(slug);
        if (!files) throw new HttpError(404, '이 주소의 페이지가 없어요. 주소 이름을 확인해요.');
        const archive = createZip(files);
        response.writeHead(200, { 'Content-Type': 'application/zip', 'Content-Length': archive.length, 'Cache-Control': 'no-store',
          'Content-Disposition': `attachment; filename="site.zip"; filename*=UTF-8''${encodeURIComponent(slug)}.zip` });
        response.end(request.method === 'HEAD' ? undefined : archive); return;
      }
      if (rawPath.startsWith('/_api/sites/') && request.method === 'DELETE') {
        const token = Buffer.from(request.headers['x-admin-token'] ?? '');
        const expected = Buffer.from(config.adminToken);
        if (!token.length || token.length !== expected.length || !timingSafeEqual(token, expected)) {
          throw new HttpError(401, '관리자 인증을 확인해요.');
        }
        let rawSlug;
        try { rawSlug = decodeURIComponent(rawPath.slice('/_api/sites/'.length)); }
        catch { throw new HttpError(400, '주소 이름을 확인하고 다시 삭제해요.'); }
        const slug = validateSlug(rawSlug);
        await store.remove(slug);await sharedDb.clear(slug);
        response.writeHead(204, { 'Cache-Control': 'no-store' }); response.end(); return;
      }
      if (rawPath === '/_api' || rawPath.startsWith('/_api/')) {
        throw new HttpError(corsPaths.has(rawPath) ? 405 : 404, '요청 주소와 방법을 확인해요.');
      }
      if (!['GET', 'HEAD'].includes(request.method)) { notFound(response, false); return; }
      const head = request.method === 'HEAD';
      let decoded;
      try { decoded = decodeURIComponent(rawPath); }
      catch { notFound(response, head); return; }
      const [, rawSlug, ...parts] = decoded.split('/');
      let slug;
      try { slug = validateSlug(rawSlug); if (parts.length && parts.join('/')) safePath(parts.join('/'), decoded.endsWith('/')); }
      catch { notFound(response, head); return; }
      if (!parts.length) {
        if (await store.available(slug)) { notFound(response, head); return; }
        response.writeHead(308, { Location: `/${encodeURIComponent(slug)}/${url.search}`, 'Cache-Control': 'no-cache' }); response.end(); return;
      }
      const relative = parts.join('/') + (decoded.endsWith('/') ? 'index.html' : '');
      const ext = path.posix.extname(relative).slice(1).toLowerCase();
      if (!Object.hasOwn(MIME, ext)) { notFound(response, head); return; }
      let opened = await store.open(slug, relative), type = MIME[ext];
      // Built single-page apps: /<slug>/about (no extension) falls back to the app's index.html.
      if (!opened && ext === '' && !decoded.endsWith('/') && await store.spa(slug)) { opened = await store.open(slug, 'index.html'); type = MIME.html; }
      if (!opened) { notFound(response, head); return; }
      const { handle, stat } = opened;
      try {
        const etag = `"${createHash('sha256').update(`${opened.version}/${relative}/${stat.size}/${stat.mtimeMs}`).digest('hex')}"`;
        const headers = { ETag: etag, 'Content-Type': type, 'Cache-Control': 'no-cache', 'Content-Length': stat.size, 'Accept-Ranges': 'bytes', 'Last-Modified': stat.mtime.toUTCString() };
        // Immutable-release ETags also detect same-second/same-size overwrites.
        // Last-Modified is informational: its second precision cannot safely yield 304.
        const inm = request.headers['if-none-match'];
        const unchanged = inm !== undefined
          ? inm.split(',').some(value => value.trim() === '*' || value.trim().replace(/^W\//, '') === etag)
          : false;
        if (unchanged) {
          delete headers['Content-Length'];
          response.writeHead(304, headers); response.end(); return;
        }
        let range;
        if (request.headers.range) {
          const match = /^bytes=(\d*)-(\d*)$/.exec(request.headers.range);
          if (match && (match[1] || match[2])) {
            const start = match[1] ? Number(match[1]) : Math.max(0, stat.size - Number(match[2]));
            const end = match[1] && match[2] ? Math.min(Number(match[2]), stat.size - 1) : stat.size - 1;
            if (Number.isSafeInteger(start) && Number.isSafeInteger(end) && start >= 0 && start <= end && start < stat.size) range = { start, end };
          }
          if (!range) { response.writeHead(416, { 'Content-Range': `bytes */${stat.size}` }); response.end(); return; }
          headers['Content-Range'] = `bytes ${range.start}-${range.end}/${stat.size}`;
          headers['Content-Length'] = range.end - range.start + 1;
        }
        response.writeHead(range ? 206 : 200, headers);
        if (head) response.end();
        else await pipeline(handle.createReadStream({ ...range, autoClose: false }), response);
      } finally { await handle.close(); }
    } catch (error) {
      request.resume();
      if (!response.headersSent && !response.destroyed) {
        const known = error instanceof HttpError;
        if (['/_api/upload','/_api/code-upload'].includes(rawPath)) {
          if (!request.readableEnded) {
            response.setHeader('Connection', 'close');
            response.shouldKeepAlive = false;
          }
          if (known && error.status === 503) response.setHeader('Retry-After', String(error.retryAfter || 3));
        }
        json(response, known ? error.status : 500, { error: known ? error.message : '문제가 생겼어요. 잠시 뒤 다시 시도해요.', ...(known && error.reason ? { reason: error.reason } : {}) });
      } else if (!response.destroyed) response.destroy();
    }
  }
  const server = http.createServer(handler);
  server.requestTimeout = 240_000;
  server.headersTimeout = 15_000;
  server.timeout = 240_000;
  server.keepAliveTimeout = 5000;
  return { server, store };
}
