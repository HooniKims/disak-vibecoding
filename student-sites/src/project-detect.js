import path from 'node:path';
import { HttpError, MAX_BYTES, normalizeName, isJunk, safePath } from './validation.js';
import { extractZip } from './zip.js';

export const MAX_SOURCE_FILES = 1000;
const BUILT = /^(dist|build|out)\/index\.html$/i;
const SERVER_DEPS = ['express', 'fastify', 'koa', 'hono', '@nestjs/core', '@hapi/hapi', 'socket.io'];
const bad = message => new HttpError(400, message);

/** Expand one level of zip files and drop junk, keeping relative paths. */
function expand(input) {
  const out = [];
  for (const file of input) {
    if (/[\x00-\x1f\x7f]/.test(file.name || '')) throw bad('파일 경로에 쓸 수 없는 특수 문자가 있어요. 파일과 폴더 이름을 확인해요.');
    const name = normalizeName(file.name).split('/').map(p => p.trim()).join('/');
    if (!name || isJunk(name)) continue;
    safePath(name);
    if (/\.zip$/i.test(name)) {
      const prefix = path.posix.dirname(name);
      for (const child of extractZip(file.data, { maxFiles: MAX_SOURCE_FILES })) {
        const childName = normalizeName(child.name);
        if (!childName || isJunk(childName)) continue;
        out.push({ name: prefix === '.' ? childName : `${prefix}/${childName}`, data: child.data });
      }
    } else out.push({ name, data: file.data });
  }
  return out;
}

/**
 * Decide how an upload is published.
 * - null: not a package.json project → existing static upload path (unchanged behaviour).
 * - {kind:'prebuilt', files}: project already contains dist/build/out → publish that folder directly.
 * - {kind:'build', files, tool}: real install + build in the isolated builder.
 * Throws a student-facing 400 for projects that need a running server.
 */
export function detectProject(input) {
  if (!input.some(f => /(^|\/)package\.json$/i.test(normalizeName(f.name || '')) || /\.zip$/i.test(f.name || ''))) return null;
  const files = expand(input);
  const manifests = files.filter(f => /(^|\/)package\.json$/.test(f.name)).sort((a, b) => a.name.split('/').length - b.name.split('/').length || a.name.localeCompare(b.name));
  if (!manifests.length) return null;
  const root = manifests[0].name.slice(0, -'package.json'.length);
  const inside = files.filter(f => f.name.startsWith(root)).map(f => ({ name: f.name.slice(root.length), data: f.data }));
  let pkg;
  try { pkg = JSON.parse(manifests[0].data.toString('utf8').replace(/^﻿/, '')); } catch { throw bad('package.json 형식이 올바르지 않아요. 쉼표와 따옴표를 확인해요.'); }
  if (!pkg || typeof pkg !== 'object') throw bad('package.json 형식이 올바르지 않아요. 쉼표와 따옴표를 확인해요.');
  const deps = { ...(pkg.dependencies || {}), ...(pkg.devDependencies || {}) };
  const has = name => Object.hasOwn(deps, name);
  const text = name => inside.find(f => f.name === name)?.data.toString('utf8') ?? '';
  const configText = prefix => ['js', 'mjs', 'cjs', 'ts', 'mts'].map(ext => text(`${prefix}.${ext}`)).join('\n');

  const built = inside.filter(f => BUILT.test(f.name) && f.data.length).sort((a, b) => a.name.localeCompare(b.name));
  if (built.length) {
    const order = ['dist/', 'build/', 'out/'];
    const dir = order.find(d => built.some(f => f.name.toLowerCase() === `${d}index.html`)) || built[0].name.replace(/index\.html$/i, '');
    return { kind: 'prebuilt', dir, files: inside.filter(f => f.name.startsWith(dir)).map(f => ({ name: f.name.slice(dir.length), data: f.data })) };
  }

  if (has('next')) throw bad('Next.js 프로젝트는 아직 자동 배포할 수 없어요. Vite로 만든 React 프로젝트를 올리거나, 내 컴퓨터에서 만든 결과물(out 폴더)을 올려요.');
  if (has('nuxt') || has('@remix-run/dev') || has('@react-router/dev') || has('@sveltejs/kit') && !has('@sveltejs/adapter-static') || has('@angular/ssr'))
    throw bad('서버에서 계속 실행해야 하는 프로젝트(SSR)는 올릴 수 없어요. 정적 웹페이지로 만드는 Vite 프로젝트를 올려요.');
  if (has('astro') && /output\s*:\s*['"](server|hybrid)['"]/.test(configText('astro.config')))
    throw bad('Astro 서버 모드는 올릴 수 없어요. output을 static으로 바꿔 올려요.');

  const script = typeof pkg.scripts?.build === 'string' ? pkg.scripts.build.trim() : '';
  const hasHtml = inside.some(f => /\.html?$/i.test(f.name));
  if (!script) {
    if (SERVER_DEPS.some(has) || (typeof pkg.scripts?.start === 'string' && !hasHtml))
      throw bad('서버 프로그램(Express 등)은 올릴 수 없어요. 브라우저에서 바로 열리는 HTML·CSS·JS나 Vite 프로젝트를 올려요.');
    if (!hasHtml) throw bad('package.json에 build 스크립트가 없어요. "build": "vite build"처럼 적은 뒤 다시 올려요.');
    return null; // plain static site that happens to carry a package.json
  }
  if (SERVER_DEPS.some(has) && !has('vite') && !has('react-scripts'))
    throw bad('서버 프로그램(Express 등)은 올릴 수 없어요. 브라우저에서 바로 열리는 HTML·CSS·JS나 Vite 프로젝트를 올려요.');
  if (inside.length > MAX_SOURCE_FILES) throw new HttpError(413, `빌드할 원본은 ${MAX_SOURCE_FILES}개 파일까지 올릴 수 있어요. node_modules·dist 폴더는 빼고 올려요.`);
  if (inside.reduce((n, f) => n + f.data.length, 0) > MAX_BYTES) throw new HttpError(413, '원본 파일 전체 크기는 20MB까지예요. 큰 그림이나 영상을 줄여요.');
  const tool = has('vite') ? 'vite' : has('react-scripts') ? 'cra' : 'other';
  return { kind: 'build', files: inside, tool, script };
}
