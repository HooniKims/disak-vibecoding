import path from 'node:path';

export const MAX_BYTES = 20 * 1024 * 1024;
export const MAX_FILES = 300;
// Raw parts accepted before junk is dropped (macOS zips double every file with ._ entries).
export const MAX_RAW_FILES = 1500;
export const MAX_REQUEST_BYTES = MAX_BYTES + 1024 * 1024;
export const RESERVED = new Set([
  '_api', '_upload', 'admin', 'api', 'assets', 'static', 'www',
  'favicon.ico', 'robots.txt', 'upload', 'uploads', 'login', 'logout',
  'auth', 'data', 'sites', 'health', 'healthz', 'index.html',
]);
export const MIME = Object.freeze({
  html: 'text/html; charset=utf-8', htm: 'text/html; charset=utf-8',
  css: 'text/css; charset=utf-8', js: 'text/javascript; charset=utf-8',
  mjs: 'text/javascript; charset=utf-8', json: 'application/json; charset=utf-8',
  '': 'text/plain; charset=utf-8',
  ...Object.fromEntries(['jsx','tsx','ts','vue','svelte','py','rb','java','c','cpp','cs','go','rs','sh'].map(ext=>[ext,'text/plain; charset=utf-8'])),
  txt: 'text/plain; charset=utf-8', md: 'text/plain; charset=utf-8',
  png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif',
  svg: 'image/svg+xml', webp: 'image/webp', ico: 'image/x-icon', bmp: 'image/bmp',
  mp3: 'audio/mpeg', wav: 'audio/wav', ogg: 'audio/ogg', mp4: 'video/mp4',
  webm: 'video/webm', woff: 'font/woff', woff2: 'font/woff2',
  ttf: 'font/ttf', otf: 'font/otf',
  pdf: 'application/pdf', csv: 'text/csv; charset=utf-8', xml: 'application/xml; charset=utf-8',
  webmanifest: 'application/manifest+json; charset=utf-8', map: 'application/json; charset=utf-8',
  avif: 'image/avif', m4a: 'audio/mp4', mov: 'video/quicktime',
});

export class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}
export function validateSlug(slug) {
  if (typeof slug === 'string') slug = slug.trim().normalize('NFC').toLowerCase();
  const current = typeof slug === 'string' && /^[가-힣a-z0-9][가-힣a-z0-9-]{0,18}[가-힣a-z0-9]$/.test(slug);
  const legacy = typeof slug === 'string' && /^[a-z0-9][a-z0-9-]{2,29}$/.test(slug);
  if ((!current && !legacy) || RESERVED.has(slug)) {
    throw new HttpError(400, '한글·영어 소문자·숫자·-로 2~20글자를 적어요. 띄어쓰기는 쓸 수 없어요. 처음과 끝에는 -를 쓸 수 없어요. 기존 영어 주소는 3~30글자도 쓸 수 있어요. 미리 정해진 일부 이름은 쓸 수 없어요.');
  }
  return slug;
}
export function safePath(name, directory = false) {
  if (typeof name !== 'string' || !name || Buffer.byteLength(name) > 1024 ||
      /[\\\x00-\x1f\x7f:]/.test(name) || name.startsWith('/')) {
    throw new HttpError(400, '파일 경로를 확인해요. 절대 경로나 특수 문자는 사용할 수 없어요.');
  }
  const clean = directory && name.endsWith('/') ? name.slice(0, -1) : name;
  if (clean.split('/').some(part => !part || part === '.' || part === '..' || Buffer.byteLength(part) > 255)) {
    throw new HttpError(400, '파일 경로에 ..이나 빈 폴더 이름을 넣지 말아요.');
  }
  return clean;
}
const ROOT_NAMES = ['dist', 'build', 'public', 'out', 'www', 'site', 'docs'];
const ENTRY_NAMES = ['index.htm', 'main.html', 'home.html', 'start.html', 'app.html', 'game.html'];
const isHtml = name => /\.html?$/i.test(name);
const depth = name => name.split('/').length - 1;
const dirOf = name => name.includes('/') ? name.slice(0, name.lastIndexOf('/') + 1) : '';

/** Browser/zip paths → one relative, forward-slash, NFC path. Returns '' when nothing usable remains. */
export function normalizeName(name) {
  if (typeof name !== 'string') return '';
  return name.normalize('NFC').replace(/\\/g, '/').replace(/^[a-zA-Z]:\//, '').replace(/^(\.?\/)+/, '').replace(/\/{2,}/g, '/');
}
/** Files the operating system or tools add; never part of a student's page. */
export function isJunk(name) {
  return name.split('/').some(part => part === '__MACOSX' || part === 'node_modules' || part === 'Thumbs.db' ||
    part === 'desktop.ini' || (part.startsWith('.') && part !== '.' && part !== '..'));
}
/**
 * Accept whatever a student drops (one HTML, loose files, folders, zip contents) and
 * turn it into a site: junk and unsupported files are skipped, the folder that holds
 * the first page becomes the root, and a first page is chosen when index.html is missing.
 */
export function classifyFiles(input) {
  if (!input.length) throw new HttpError(400, '올릴 파일을 골라요. HTML 파일 하나만 올려도 되고 폴더나 zip 파일을 올려도 돼요.');
  const skipped = [];
  let files = [];
  const seen = new Set();
  for (const file of input) {
    if (/[\x00-\x1f\x7f]/.test(file.name || '')) throw new HttpError(400, '파일 경로의 특수 문자를 확인해요.');
    const name = normalizeName(file.name).split('/').map(part => part.trim()).join('/');
    if (!name || isJunk(name)) continue;
    const safe = safePath(name); // '..', control characters and over-long names stay hard errors
    const ext = path.posix.extname(safe).slice(1).toLowerCase();
    if (!Object.hasOwn(MIME, ext)) { skipped.push(safe); continue; }
    if (seen.has(safe)) files = files.filter(file => file.name !== safe);
    seen.add(safe);
    files.push({ name: safe, data: file.data });
  }
  const pages = files.filter(file => isHtml(file.name));
  if (!pages.length) {
    throw new HttpError(400, 'HTML 파일이 없어요. ChatGPT가 만든 .html 파일을 함께 골라요. 코드만 있다면 업로드 화면에서 [코드만 있어요]를 눌러요.');
  }
  // 1) Root = the shallowest folder with index.html; build-output names win ties.
  const indexes = pages.filter(file => /(^|\/)index\.html$/i.test(file.name));
  const pool = indexes.length ? indexes : pages;
  const shallow = Math.min(...pool.map(file => depth(file.name)));
  const rank = dir => { const i = ROOT_NAMES.indexOf(dir.split('/').at(-2)?.toLowerCase()); return i < 0 ? ROOT_NAMES.length : i; };
  const roots = [...new Set(pool.filter(file => depth(file.name) === shallow).map(file => dirOf(file.name)))]
    .sort((a, b) => rank(a) - rank(b) || a.localeCompare(b));
  const root = roots[0];
  if (root) {
    const outside = files.filter(file => !file.name.startsWith(root));
    for (const file of outside) skipped.push(file.name);
    files = files.filter(file => file.name.startsWith(root)).map(file => ({ name: file.name.slice(root.length), data: file.data }));
  }
  // 2) First page: index.html in any letter case, else a well-known name, else the only/first page.
  let entry = 'index.html';
  if (!files.some(file => file.name === 'index.html')) {
    const top = files.filter(file => isHtml(file.name) && !file.name.includes('/'));
    const exact = top.find(file => file.name.toLowerCase() === 'index.html');
    const chosen = exact || ENTRY_NAMES.map(name => top.find(file => file.name.toLowerCase() === name)).find(Boolean) ||
      [...top].sort((a, b) => a.name.localeCompare(b.name))[0];
    if (!chosen) throw new HttpError(400, '첫 화면으로 쓸 HTML 파일을 찾지 못했어요. HTML 파일을 다시 골라요.');
    entry = chosen.name;
    if (exact) chosen.name = 'index.html';
    else files.push({ name: 'index.html', data: chosen.data });
  }
  if (files.length > MAX_FILES) throw new HttpError(413, '파일은 300개까지 올릴 수 있어요. 파일 수를 줄여요.');
  let total = 0;
  for (const file of files) {
    total += file.data.length;
    if (total > MAX_BYTES) throw new HttpError(413, '파일 전체 크기는 20MB까지예요. 큰 파일의 크기를 줄여요.');
  }
  const names = new Set(files.map(file => file.name));
  if (names.size !== files.length) throw new HttpError(400, '같은 경로의 파일이 두 개 있어요. 파일 이름을 확인해요.');
  for (const file of files) {
    const parts = file.name.split('/');
    while (parts.length > 1) {
      parts.pop();
      if (names.has(parts.join('/'))) throw new HttpError(400, '파일과 폴더의 이름이 겹쳐요. 이름을 바꿔요.');
    }
  }
  return { files, entry, skipped: [...new Set(skipped)].slice(0, 20) };
}
export function validateFiles(input) { return classifyFiles(input).files; }
