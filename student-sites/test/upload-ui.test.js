import test from 'node:test';
import assert from 'node:assert/strict';
import * as fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import vm from 'node:vm';
import {
  uploadPage,
  uploadStyle,
  uploadScript,
  homePage,
  adminPage,
  adminScript,
} from '../src/upload-page.js';
import { createApp } from '../src/server.js';
import { packBundle, unpackBundle } from '../src/bundle.js';

/**
 * Lightweight DOM + XMLHttpRequest harness for testing uploadPage/app.js and adminPage/admin.js.
 */
function createPageDom(htmlSource, scriptSource, {
  fetchImpl,
  xhrImpl,
  clipboardWrite,
  formDataImpl,
  nowMs,
  storageFail = false,
  confirmImpl = () => true,
} = {}) {
  const elements = new Map();
  const stepItems = [];

  class MockElement {
    constructor(tagName, id = '', attrs = {}) {
      this.tagName = tagName.toUpperCase();
      this.id = id;
      this.hidden = Boolean(attrs.hidden);
      this.disabled = Boolean(attrs.disabled);
      this.value = attrs.value ?? '';
      this._textContent = attrs.textContent || '';
      this.href = attrs.href || '';
      this.className = attrs.className || '';
      this.files = [];
      this.dataset = { ...(attrs.dataset || {}) };
      this.attributes = new Map(Object.entries(attrs.attributes || {}));
      this.children = [];
      this.listeners = new Map();
      const classes = new Set((attrs.className || '').split(/\s+/).filter(Boolean));
      this.classList = {
        add: (...names) => names.forEach(n => classes.add(n)),
        remove: (...names) => names.forEach(n => classes.delete(n)),
        toggle: (name, force) => {
          const shouldHave = force === undefined ? !classes.has(name) : Boolean(force);
          if (shouldHave) classes.add(name);
          else classes.delete(name);
          return shouldHave;
        },
        contains: name => classes.has(name),
      };
    }
    get textContent() { return this._textContent; }
    set textContent(val) {
      this._textContent = String(val ?? '');
      if (this._textContent === '') this.children = [];
    }
    setAttribute(name, val) {
      this.attributes.set(name, String(val));
      if (name === 'value') this.value = val;
    }
    getAttribute(name) { return this.attributes.get(name) ?? null; }
    removeAttribute(name) {
      this.attributes.delete(name);
      if (name === 'value') this.value = undefined;
    }
    addEventListener(type, fn) {
      if (!this.listeners.has(type)) this.listeners.set(type, []);
      this.listeners.get(type).push(fn);
    }
    async dispatchEvent(type, eventInit = {}) {
      const handlers = this.listeners.get(type) || [];
      const event = {
        type,
        target: eventInit.target || this,
        preventDefault() { this.defaultPrevented = true; },
        ...eventInit,
      };
      for (const fn of handlers) await fn(event);
      return event;
    }
    click() {
      this.clicked = (this.clicked || 0) + 1;
      return this.dispatchEvent('click');
    }
    focus() { this.focused = true; }
    scrollIntoView() { this.scrolled = true; }
    append(...nodes) {
      for (const node of nodes) this.children.push(node);
    }
    querySelectorAll(selector) {
      if (selector === 'li[data-step]') return stepItems;
      return [];
    }
  }

  const tagRegex = /<([a-z0-9]+)\b([^>]*)>/gi;
  let match;
  while ((match = tagRegex.exec(htmlSource)) !== null) {
    const [, tag, attrStr] = match;
    const idMatch = /\bid="([^"]+)"/.exec(attrStr);
    const stepMatch = /\bdata-step="([^"]+)"/.exec(attrStr);
    const hidden = /\bhidden\b/.test(attrStr);
    const classMatch = /\bclass="([^"]+)"/.exec(attrStr);
    if (idMatch) {
      const id = idMatch[1];
      const initVal = tag.toLowerCase() === 'select' ? 'all' : '';
      elements.set(id, new MockElement(tag, id, { hidden, className: classMatch?.[1] || '', value: initVal }));
    }
    if (stepMatch) {
      const li = new MockElement('li', '', { dataset: { step: stepMatch[1] } });
      stepItems.push(li);
    }
  }

  const storage = new Map();
  const windowListeners = new Map();
  const location = { href: 'https://alluser.kr/upload' };
  const document = {
    body: new MockElement('body'),
    getElementById: id => elements.get(id) || null,
    createElement: tag => new MockElement(tag),
  };
  const window = {
    addEventListener(type, fn) {
      if (!windowListeners.has(type)) windowListeners.set(type, []);
      windowListeners.get(type).push(fn);
    },
  };

  class MockFormData {
    constructor() { this.entries = []; }
    append(name, value, filename) { this.entries.push({ name, value, filename }); }
  }

  class DefaultMockXHR {
    constructor() {
      this.reqHeaders = {};
      this.upload = {};
      this.status = 0;
      this.responseText = '';
      this._resHeaders = null;
    }
    open(method, url) {
      this.method = method;
      this.url = url;
    }
    setRequestHeader(k, v) {
      this.reqHeaders[k] = v;
    }
    getResponseHeader(name) {
      return this._resHeaders?.get?.(name) ?? null;
    }
    send(body) {
      const runner = xhrImpl
        ? () => xhrImpl(this, body)
        : async () => {
            if (this.upload.onprogress) {
              this.upload.onprogress({ lengthComputable: true, loaded: 50, total: 100 });
              this.upload.onprogress({ lengthComputable: true, loaded: 100, total: 100 });
            }
            if (this.upload.onload) this.upload.onload();
            const res = await fetchImpl(this.url, { method: this.method, headers: this.reqHeaders, body });
            this.status = res.status;
            this._resHeaders = res.headers;
            const jsonObj = await res.json();
            this.responseText = JSON.stringify(jsonObj);
            if (this.onload) this.onload();
          };
      Promise.resolve().then(runner).catch(err => {
        if (this.onerror) this.onerror(err);
      });
    }
  }

  const defaultFetch = async (url, init = {}) => {
    if (fetchImpl) {
      try {
        return await fetchImpl(url, init);
      } catch (err) {
        if (url === '/_api/my-sites') {
          return { ok: true, status: 200, json: async () => ({ sites: [], unknown: [] }) };
        }
        throw err;
      }
    }
    if (url === '/_api/my-sites') {
      return { ok: true, status: 200, json: async () => ({ sites: [], unknown: [] }) };
    }
    throw new Error(`unexpected fetch: ${url}`);
  };

  const context = vm.createContext({
    document,
    window,
    location,
    confirm: confirmImpl,
    localStorage: {
      getItem: k => {
        if (storageFail) throw new Error('QuotaExceededError');
        return storage.get(k) ?? null;
      },
      setItem: (k, v) => {
        if (storageFail) throw new Error('QuotaExceededError');
        storage.set(k, String(v));
      },
      removeItem: k => {
        if (storageFail) throw new Error('QuotaExceededError');
        storage.delete(k);
      },
    },
    navigator: {
      clipboard: {
        writeText: clipboardWrite || (async () => {}),
      },
    },
    Blob,
    FormData: formDataImpl || MockFormData,
    XMLHttpRequest: DefaultMockXHR,
    TypeError,
    Error,
    Number,
    String,
    Boolean,
    Array,
    Object,
    Set,
    Map,
    Promise,
    Math,
    Date,
    JSON,
    isNaN,
    encodeURIComponent,
    decodeURI,
    setTimeout,
    clearTimeout,
    __UPLOAD_POLL_MS: 5,
    __UPLOAD_RETRY_SCALE_MS: 2,
    __UPLOAD_NOW_MS: nowMs,
    fetch: defaultFetch,
  });
  context.globalThis = context;

  vm.runInContext(scriptSource, context);
  return { elements, stepItems, storage, document, location, context };
}

function createUploadDom(options = {}) {
  return createPageDom(uploadPage, uploadScript, options);
}

test('homePage, uploadPage, adminPage and uploadStyle expose required structure, CSP-safe links, and ownership guidance', () => {
  // 1) homePage: static guide without public gallery or scripts
  assert.doesNotMatch(homePage, /<script/i);
  assert.match(homePage, /href="\/upload"/);
  assert.match(homePage, /href="\/admin"/);
  assert.match(homePage, /전체 작품 목록은 공개하지 않아요/);
  assert.match(homePage, /주소를 아는 사람이라면 누구나/);

  // 2) uploadPage: folder upload + my sites + shared PC notice + editKey callout + progress bar
  assert.match(uploadPage, /<input id="folder" type="file" webkitdirectory/);
  assert.match(uploadPage, /id="my-sites-section"/);
  assert.match(uploadPage, /같은 브라우저를 쓰는 사람은 이 목록을 볼 수 있어요\. 공용 컴퓨터에서는 다 쓰고 나서 <b>\[내 정보 지우기\]<\/b>를 눌러요/);
  assert.match(uploadPage, /id="issued-key-box"/);
  assert.match(uploadPage, /<progress id="upload-bar" value="0" max="100" aria-label="파일 업로드 진행률"><\/progress>/);
  assert.match(uploadPage, /id="build-elapsed"/);

  // 3) adminPage: no inline data/tokens, NAS hash storage notice (no keychain), 10+ chars and NAS recovery notice
  assert.match(adminPage, /<script src="\/admin\/app\.js" defer><\/script>/);
  assert.doesNotMatch(adminPage, /키체인/);
  assert.doesNotMatch(adminScript, /키체인/);
  assert.match(adminPage, /바꾼 비밀번호는 NAS 서버에 암호화된 형태\(해시\)로만 저장돼요\. 새 비밀번호는 선생님이 직접 기억하거나 안전한 곳에 적어 두세요/);
  assert.match(adminPage, /새 비밀번호 \(10글자 이상\)/);
  assert.match(adminPage, /비밀번호를 잊어버렸다면 NAS 관리자가 서버에서 재설정해요/);

  // 4) GitHub style light palette
  assert.match(uploadStyle, /#f6f8fa/);
  assert.match(uploadStyle, /#d0d7de/);
  assert.match(uploadStyle, /#1f883d/);
});

test('folder input preserves relative paths, normalizes NFC, and excludes node_modules/.git/dotfiles/OS junk with count notice', async () => {
  const { elements } = createUploadDom();
  const folderInput = elements.get('folder');

  const nfdPath = 'my-react-app/src/컴포넌트/헤더.tsx'.normalize('NFD');
  folderInput.files = [
    { webkitRelativePath: 'my-react-app/package.json', name: 'package.json', size: 320 },
    { webkitRelativePath: 'my-react-app/src/App.tsx', name: 'App.tsx', size: 1024 },
    { webkitRelativePath: nfdPath, name: '헤더.tsx', size: 512 },
    { webkitRelativePath: 'my-react-app/node_modules/react/index.js', name: 'index.js', size: 4096 },
    { webkitRelativePath: 'my-react-app/.git/HEAD', name: 'HEAD', size: 40 },
    { webkitRelativePath: 'my-react-app/.env', name: '.env', size: 64 },
    { webkitRelativePath: 'my-react-app/.env.local', name: '.env.local', size: 64 },
    { webkitRelativePath: 'my-react-app/.npmrc', name: '.npmrc', size: 32 },
    { webkitRelativePath: 'my-react-app/.DS_Store', name: '.DS_Store', size: 128 },
    { webkitRelativePath: 'my-react-app/.vscode/settings.json', name: 'settings.json', size: 90 },
    { webkitRelativePath: 'my-react-app/__MACOSX/._App.tsx', name: '._App.tsx', size: 80 },
    { webkitRelativePath: 'my-react-app/Thumbs.db', name: 'Thumbs.db', size: 80 },
    { webkitRelativePath: 'my-react-app/desktop.ini', name: 'desktop.ini', size: 80 },
  ];

  await folderInput.dispatchEvent('change', { target: folderInput });

  assert.equal(elements.get('chosen').hidden, false);
  assert.match(elements.get('count').textContent, /고른 파일 3개/);
  const listedNames = elements.get('list').children.map(li => li.textContent);
  assert.deepEqual(listedNames, [
    'my-react-app/package.json',
    'my-react-app/src/App.tsx',
    'my-react-app/src/컴포넌트/헤더.tsx',
  ]);
  assert.equal(elements.get('excluded-note').hidden, false);
  assert.equal(elements.get('excluded-note').textContent, 'node_modules·.git·숨김 파일 등 10개는 빼고 올려요.');
  assert.equal(elements.get('project-badge').hidden, false);
  assert.match(elements.get('project-badge').textContent, /package\.json/);
});

test('drag-and-drop directory recursion walks multi-batch readEntries and skips excluded directories without traversing inside', async () => {
  const { elements } = createUploadDom();
  const drop = elements.get('drop');

  const fileEntry = (fullPath, size = 200) => ({
    isFile: true,
    name: fullPath.split('/').pop(),
    fullPath,
    file: cb => cb({ name: fullPath.split('/').pop(), size }),
  });

  const dirEntry = (name, fullPath, batches) => {
    let idx = 0;
    return {
      isFile: false,
      name,
      fullPath,
      createReader: () => ({
        readEntries: cb => cb(batches[idx++] || []),
      }),
    };
  };

  const forbiddenDir = name => ({
    isFile: false,
    name,
    fullPath: `/vite-project/${name}`,
    createReader: () => { throw new Error(`must not traverse ${name}`); },
  });

  const rootEntry = dirEntry('vite-project', '/vite-project', [
    [
      fileEntry('/vite-project/package.json', 250),
      forbiddenDir('node_modules'),
      forbiddenDir('.git'),
    ],
    [
      dirEntry('src', '/vite-project/src', [
        [fileEntry('/vite-project/src/main.tsx', 600), fileEntry('/vite-project/src/.env.production', 50)],
        [],
      ]),
    ],
    [],
  ]);

  await drop.dispatchEvent('drop', {
    dataTransfer: {
      items: [{ kind: 'file', webkitGetAsEntry: () => rootEntry, getAsFile: () => null }],
      files: [],
    },
  });

  const listedNames = elements.get('list').children.map(li => li.textContent);
  assert.deepEqual(listedNames, [
    'vite-project/package.json',
    'vite-project/src/main.tsx',
  ]);
  assert.equal(elements.get('excluded-note').hidden, false);
  assert.equal(elements.get('excluded-note').textContent, 'node_modules·.git·숨김 파일 등 3개는 빼고 올려요.');
});

test('client pre-checks file count limits (300 for static, 1000 for package.json build project) and 20MB size limit', async () => {
  const { elements } = createUploadDom();
  const filesInput = elements.get('files');
  const clearBtn = elements.get('clear');

  filesInput.files = Array.from({ length: 301 }, (_, i) => ({ name: `page-${i}.html`, size: 100 }));
  await filesInput.dispatchEvent('change', { target: filesInput });
  assert.equal(elements.get('status').textContent, '파일은 300개까지 올릴 수 있어요. 파일 수를 줄여요.');
  assert.equal(elements.get('status').classList.contains('bad'), true);

  await clearBtn.click();
  filesInput.files = [
    { webkitRelativePath: 'app/package.json', name: 'package.json', size: 100 },
    ...Array.from({ length: 349 }, (_, i) => ({ webkitRelativePath: `app/src/mod-${i}.ts`, name: `mod-${i}.ts`, size: 100 })),
  ];
  await filesInput.dispatchEvent('change', { target: filesInput });
  assert.equal(elements.get('status').textContent, '');
  assert.equal(elements.get('status').classList.contains('bad'), false);

  await clearBtn.click();
  filesInput.files = [
    { webkitRelativePath: 'app/package.json', name: 'package.json', size: 100 },
    ...Array.from({ length: 1000 }, (_, i) => ({ webkitRelativePath: `app/src/mod-${i}.ts`, name: `mod-${i}.ts`, size: 100 })),
  ];
  await filesInput.dispatchEvent('change', { target: filesInput });
  assert.equal(elements.get('status').textContent, '빌드할 원본은 1000개 파일까지 올릴 수 있어요. 필요 없는 파일을 빼고 다시 골라요.');
  assert.equal(elements.get('status').classList.contains('bad'), true);

  await clearBtn.click();
  filesInput.files = [{ name: 'huge.png', size: 21 * 1024 * 1024 }];
  await filesInput.dispatchEvent('change', { target: filesInput });
  assert.equal(elements.get('status').textContent, '파일 전체 크기가 20MB를 넘어요. 큰 그림이나 영상을 빼요.');
  assert.equal(elements.get('status').classList.contains('bad'), true);
});

test('XMLHttpRequest upload.onprogress reports real byte %, indeterminate state, and transitions at 100% to server checking', async () => {
  const snapshots = [];
  const { elements } = createUploadDom({
    fetchImpl: async url => {
      if (url === '/_api/code-check') return { ok: true, status: 200, json: async () => ({ available: true, mine: false }) };
      if (url === '/_api/my-sites') return { ok: true, status: 200, json: async () => ({ sites: [], unknown: [] }) };
      throw new Error(`Unexpected fetch URL: ${url}`);
    },
    xhrImpl: async xhr => {
      xhr.upload.onprogress({ lengthComputable: false, loaded: 4096, total: 0 });
      snapshots.push({
        hidden: elements.get('upload-progress-wrap').hidden,
        valuenow: elements.get('upload-bar').getAttribute('aria-valuenow'),
        label: elements.get('upload-bar-label').textContent,
        pct: elements.get('upload-bar-pct').textContent,
      });

      xhr.upload.onprogress({ lengthComputable: true, loaded: 45 * 1024, total: 100 * 1024 });
      snapshots.push({
        hidden: elements.get('upload-progress-wrap').hidden,
        valuenow: elements.get('upload-bar').getAttribute('aria-valuenow'),
        label: elements.get('upload-bar-label').textContent,
        pct: elements.get('upload-bar-pct').textContent,
        status: elements.get('status').textContent,
      });

      xhr.upload.onprogress({ lengthComputable: true, loaded: 100 * 1024, total: 100 * 1024 });
      snapshots.push({
        hidden: elements.get('upload-progress-wrap').hidden,
        valuenow: elements.get('upload-bar').getAttribute('aria-valuenow'),
        label: elements.get('upload-bar-label').textContent,
        pct: elements.get('upload-bar-pct').textContent,
        status: elements.get('status').textContent,
        resultHidden: elements.get('result').hidden,
      });

      xhr.status = 200;
      xhr.responseText = JSON.stringify({
        slug: '민수',
        editKey: 'k7m2p-x4q9d-a1b2c-d3e4f-g5h6j',
        url: 'https://alluser.kr/민수/',
        files: 1,
        entry: 'index.html',
        skipped: [],
        fixed: [],
        missing: [],
      });
      xhr.onload();
    },
  });

  elements.get('code').value = 'secret';
  elements.get('slug').value = '민수';
  const filesInput = elements.get('files');
  filesInput.files = [{ name: 'index.html', size: 100 * 1024 }];
  await filesInput.dispatchEvent('change', { target: filesInput });
  await elements.get('upload').dispatchEvent('submit');

  assert.equal(snapshots[0].hidden, false);
  assert.equal(snapshots[0].valuenow, null);
  assert.equal(snapshots[0].label, '파일을 올리고 있어요…');
  assert.match(snapshots[0].pct, /4KB 전송 중/);

  assert.equal(snapshots[1].valuenow, '45');
  assert.equal(snapshots[1].label, '파일을 올리고 있어요 (45%)');
  assert.equal(snapshots[1].pct, '45% (45KB / 100KB)');

  assert.equal(snapshots[2].valuenow, '100');
  assert.equal(snapshots[2].label, '파일 전송 완료 · 서버가 파일을 확인하고 있어요');
  assert.equal(snapshots[2].pct, '100% · 서버 확인 중');
  assert.equal(snapshots[2].status, '서버가 파일을 확인하고 있어요.');
  assert.equal(snapshots[2].resultHidden, true);

  assert.equal(elements.get('upload-progress-wrap').hidden, true);
  assert.equal(elements.get('result').hidden, false);
  assert.equal(elements.get('issued-key-box').hidden, false);
  assert.equal(elements.get('issued-key-value').textContent, 'k7m2p-x4q9d-a1b2c-d3e4f-g5h6j');
});

test('student editKey lifecycle: auto-remembers key, sends X-Edit-Key on reupload/build poll, imports key on other device, clears on shared PC, and warns if storage fails', async () => {
  const issuedKey = 'k7m2p-x4q9d-11111-22222-33333';
  const importedKey = 'z9y8x-w7v6u-44444-55555-66666';
  const seenCheckHeaders = [];
  const seenUploadHeaders = [];

  const { elements, storage } = createUploadDom({
    fetchImpl: async (url, init = {}) => {
      if (url === '/_api/code-check') {
        seenCheckHeaders.push(init.headers);
        const body = JSON.parse(init.body);
        if (body.slug === '남의주소' && !init.headers['X-Edit-Key']) {
          return { ok: true, status: 200, json: async () => ({ available: false, mine: false, reason: 'needs_key' }) };
        }
        if (body.slug === '예전주소') {
          return { ok: true, status: 200, json: async () => ({ available: false, mine: false, reason: 'legacy' }) };
        }
        return { ok: true, status: 200, json: async () => ({ available: true, mine: Boolean(init.headers['X-Edit-Key']) }) };
      }
      if (url === '/_api/code-upload') {
        seenUploadHeaders.push(init.headers);
        const slugEntry = init.body?.entries?.find?.(e => e.name === 'slug');
        if (slugEntry?.value === '남의주소' && !init.headers['X-Edit-Key']) {
          return {
            ok: false,
            status: 409,
            headers: { get: () => null },
            json: async () => ({
              error: '이미 있는 주소예요. 내가 만든 주소라면 수정 키를 입력하고, 새 페이지라면 다른 주소 이름을 정해요.',
              reason: 'needs_key',
            }),
          };
        }
        const isFirst = !init.headers['X-Edit-Key'];
        return {
          ok: true,
          status: 200,
          headers: { get: () => null },
          json: async () => ({
            slug: '내첫주소',
            ...(isFirst ? { editKey: issuedKey } : {}),
            url: 'https://alluser.kr/내첫주소/',
            files: 1,
            entry: 'index.html',
            skipped: [],
            fixed: [],
            missing: [],
          }),
        };
      }
      if (url === '/_api/my-sites') {
        const { keys } = JSON.parse(init.body);
        const sites = [];
        const unknown = [];
        keys.forEach((k, idx) => {
          if (k === issuedKey) sites.push({ key: idx, slug: '내첫주소', url: 'https://alluser.kr/내첫주소/', updatedAt: '2026-11-16T09:00:00.000Z' });
          else if (k === importedKey) sites.push({ key: idx, slug: '집에서 만든주소', url: 'https://alluser.kr/집에서 만든주소/', updatedAt: '2026-11-16T09:30:00.000Z' });
          else unknown.push(idx);
        });
        return { ok: true, status: 200, json: async () => ({ sites, unknown }) };
      }
      throw new Error(`Unexpected URL: ${url}`);
    },
  });

  // 1) First upload gets editKey and stores in localStorage['alluser.siteKeys']
  elements.get('code').value = 'code1';
  elements.get('slug').value = '내첫주소';
  const filesInput = elements.get('files');
  filesInput.files = [{ name: 'index.html', size: 100 }];
  await filesInput.dispatchEvent('change', { target: filesInput });
  await elements.get('upload').dispatchEvent('submit');

  assert.equal(seenUploadHeaders[0]['X-Edit-Key'], undefined);
  assert.deepEqual(JSON.parse(storage.get('alluser.siteKeys')), { '내첫주소': issuedKey });
  assert.equal(elements.get('issued-key-box').hidden, false);
  assert.equal(elements.get('issued-key-value').textContent, issuedKey);
  assert.equal(elements.get('slug-key-hint').hidden, false);

  // 2) Second upload to same slug automatically sends X-Edit-Key from storage
  await elements.get('upload').dispatchEvent('submit');
  assert.equal(seenCheckHeaders.at(-1)['X-Edit-Key'], issuedKey);
  assert.equal(seenUploadHeaders.at(-1)['X-Edit-Key'], issuedKey);

  // 3) Check needs_key and legacy rejection messages
  elements.get('slug').value = '남의주소';
  await elements.get('slug').dispatchEvent('input');
  await elements.get('upload').dispatchEvent('submit');
  assert.match(elements.get('status').textContent, /내가 만든 주소라면 수정 키를 입력/);
  assert.equal(elements.get('edit-key').focused, true);

  elements.get('slug').value = '예전주소';
  await elements.get('upload').dispatchEvent('submit');
  assert.match(elements.get('status').textContent, /선생님께 수정 키를 받아서 입력/);

  // 4) Import key from another device via #import-key-form
  elements.get('import-key').value = importedKey;
  await elements.get('import-key-form').dispatchEvent('submit');
  assert.equal(elements.get('slug').value, '집에서 만든주소');
  assert.equal(elements.get('my-sites-list').hidden, false);
  assert.equal(elements.get('my-sites-list').children.length, 2);

  // 5) Shared PC: [내 정보 지우기] wipes all saved keys and inputs
  await elements.get('clear-my-info').click();
  assert.deepEqual(JSON.parse(storage.get('alluser.siteKeys')), {});
  assert.equal(elements.get('slug').value, '');
  assert.equal(elements.get('my-sites-list').hidden, true);
  assert.match(elements.get('my-sites-status').textContent, /모두 지웠어요/);

  // 6) Private mode (storageFail = true) warns student to write down the key immediately
  const priv = createUploadDom({
    storageFail: true,
    fetchImpl: async url => {
      if (url === '/_api/code-check') return { ok: true, status: 200, json: async () => ({ available: true, mine: false }) };
      if (url === '/_api/code-upload') {
        return {
          ok: true,
          status: 200,
          headers: { get: () => null },
          json: async () => ({ slug: '사생활', editKey: issuedKey, url: 'https://alluser.kr/사생활/', files: 1 }),
        };
      }
      return { ok: true, status: 200, json: async () => ({ sites: [], unknown: [] }) };
    },
  });
  priv.elements.get('code').value = 'code1';
  priv.elements.get('slug').value = '사생활';
  priv.elements.get('files').files = [{ name: 'index.html', size: 80 }];
  await priv.elements.get('files').dispatchEvent('change', { target: priv.elements.get('files') });
  await priv.elements.get('upload').dispatchEvent('submit');
  assert.equal(priv.elements.get('issued-key-box').hidden, false);
  assert.equal(priv.elements.get('issued-key-warning').hidden, false);
});

test('build job lifecycle uses X-Edit-Key on /_api/builds/:id, hides upload % bar, shows phaseStartedAt elapsed time + limits, and handles transient poll errors', async () => {
  const fixedNow = Date.parse('2026-11-16T05:01:15.000Z');
  const elapsedSnapshots = [];
  const buildAuthHeaders = [];
  const issuedKey = 'b1u2i-l3d4k-55555-66666-77777';

  const pollResponses = [
    {
      status: 200,
      body: {
        id: 'job123',
        slug: '민수',
        status: 'queued',
        position: 2,
        ahead: 1,
        message: '차례를 기다려요.',
        createdAt: '2026-11-16T05:00:00.000Z',
        phaseStartedAt: '2026-11-16T05:01:00.000Z',
        limits: { installSeconds: 240, buildSeconds: 180, waitSeconds: 900 },
        log: [],
      },
    },
    { throwNetworkError: true },
    {
      status: 200,
      body: {
        id: 'job123',
        slug: '민수',
        status: 'installing',
        position: 0,
        ahead: 0,
        message: '필요한 도구(의존성)를 내려받고 있어요.',
        createdAt: '2026-11-16T05:00:00.000Z',
        phaseStartedAt: '2026-11-16T05:00:50.000Z',
        limits: { installSeconds: 240, buildSeconds: 180, waitSeconds: 900 },
        log: ['added 84 packages'],
      },
    },
    {
      status: 200,
      body: {
        id: 'job123',
        slug: '민수',
        status: 'building',
        position: 0,
        ahead: 0,
        message: '코드를 웹페이지로 만들고 있어요.',
        createdAt: '2026-11-16T05:00:00.000Z',
        phaseStartedAt: '2026-11-16T05:00:00.000Z',
        limits: { installSeconds: 240, buildSeconds: 180, waitSeconds: 900 },
        log: ['vite v6.0.0 building for production...', '<img src=x onerror=alert(1)>'],
      },
    },
    {
      status: 200,
      body: {
        id: 'job123',
        slug: '민수',
        status: 'publishing',
        position: 0,
        ahead: 0,
        message: '만든 웹페이지를 주소에 올리고 있어요.',
        createdAt: '2026-11-16T05:00:00.000Z',
        phaseStartedAt: '2026-11-16T05:01:12.000Z',
        limits: { installSeconds: 240, buildSeconds: 180, waitSeconds: 900 },
        log: ['✓ built in 2.1s'],
      },
    },
    {
      status: 200,
      body: {
        id: 'job123',
        slug: '민수',
        status: 'done',
        url: 'https://alluser.kr/%EB%AF%BC%EC%88%98/',
        files: 4,
        entry: 'index.html',
        skipped: [],
        fixed: ['상대 경로로 정리했어요.'],
        missing: [],
        createdAt: '2026-11-16T05:00:00.000Z',
        phaseStartedAt: '2026-11-16T05:01:12.000Z',
        finishedAt: '2026-11-16T05:01:15.000Z',
        log: ['✓ built in 2.1s'],
      },
    },
  ];
  let pollIndex = 0;

  const { elements, stepItems } = createUploadDom({
    nowMs: fixedNow,
    fetchImpl: async (url, init = {}) => {
      if (url === '/_api/code-check') {
        return { ok: true, status: 200, json: async () => ({ available: true, mine: false }) };
      }
      if (url === '/_api/code-upload') {
        return {
          ok: true,
          status: 202,
          headers: { get: () => null },
          json: async () => ({
            slug: '민수',
            editKey: issuedKey,
            build: {
              id: 'job123',
              status: 'queued',
              position: 3,
              ahead: 2,
              createdAt: '2026-11-16T05:01:10.000Z',
              phaseStartedAt: '2026-11-16T05:01:10.000Z',
              limits: { installSeconds: 240, buildSeconds: 180, waitSeconds: 900 },
              statusUrl: '/_api/builds/job123',
            },
          }),
        };
      }
      if (url === '/_api/builds/job123') {
        buildAuthHeaders.push(init.headers);
        elapsedSnapshots.push({
          uploadBarHidden: elements.get('upload-progress-wrap').hidden,
          elapsed: elements.get('build-elapsed').textContent,
          detail: elements.get('build-detail').textContent,
          failHidden: elements.get('build-fail').hidden,
        });
        const next = pollResponses[pollIndex++];
        if (next.throwNetworkError) throw new TypeError('temporary socket hang up');
        return {
          ok: next.status === 200,
          status: next.status,
          json: async () => next.body,
        };
      }
      throw new Error(`Unexpected URL: ${url}`);
    },
  });

  elements.get('code').value = 'secret-code';
  elements.get('slug').value = '민수';
  const folderInput = elements.get('folder');
  folderInput.files = [
    { webkitRelativePath: 'my-vite/package.json', name: 'package.json', size: 200 },
    { webkitRelativePath: 'my-vite/src/App.tsx', name: 'App.tsx', size: 500 },
  ];
  await folderInput.dispatchEvent('change', { target: folderInput });
  await elements.get('upload').dispatchEvent('submit');

  // Every poll to /_api/builds/job123 sent X-Edit-Key from the 202 response
  assert.ok(buildAuthHeaders.length >= 5);
  for (const h of buildAuthHeaders) {
    assert.equal(h['X-Edit-Key'], issuedKey);
  }

  for (const snap of elapsedSnapshots) {
    assert.equal(snap.uploadBarHidden, true);
    assert.equal(snap.failHidden, true);
  }

  assert.equal(elapsedSnapshots[0].elapsed, '5초째 · 최대 15분 대기');
  assert.equal(elapsedSnapshots[0].detail, '앞에 2개가 먼저 만들어지고 있어요. (대기 3번째)');
  assert.match(elapsedSnapshots[2].detail, /연결이 잠깐 흔들렸어요/);
  assert.equal(elapsedSnapshots[3].elapsed, '25초째 · 최대 4분까지 걸릴 수 있어요');
  assert.equal(elapsedSnapshots[4].elapsed, '1분 15초째 · 최대 3분까지 걸릴 수 있어요');
  assert.equal(elements.get('build-elapsed').textContent, '총 75초 걸렸어요');
  for (const li of stepItems) {
    assert.equal(li.dataset.state, 'done', `step ${li.dataset.step} should be done`);
  }
  assert.equal(elements.get('result').hidden, false);
});

test('teacher admin UI: session check, login, CSRF headers on key issue/delete/password change, and logout', async () => {
  const csrf = 'csrf-token-999';
  let loggedIn = false;
  let sites = [
    { slug: '민수', url: 'https://alluser.kr/민수/', updatedAt: '2026-11-16T08:00:00.000Z', owner: 'legacy', spa: false },
    { slug: '지영', url: 'https://alluser.kr/지영/', updatedAt: '2026-11-16T09:00:00.000Z', owner: 'key', spa: true },
    { slug: '수업팀', url: 'https://alluser.kr/수업팀/', updatedAt: '2026-11-16T09:30:00.000Z', owner: 'account', spa: false },
  ];
  const calls = [];

  const { elements, storage } = createPageDom(adminPage, adminScript, {
    fetchImpl: async (url, init = {}) => {
      calls.push({ url, method: init.method || 'GET', headers: init.headers || {}, body: init.body });
      if (url === '/_api/admin/session') {
        return {
          ok: true,
          status: 200,
          json: async () => (loggedIn ? { loggedIn: true, csrf, expiresAt: '2026-11-16T18:00:00.000Z' } : { loggedIn: false }),
        };
      }
      if (url === '/_api/admin/login') {
        const { password } = JSON.parse(init.body);
        if (password !== 'teacher-strong-pass') {
          return { ok: false, status: 401, json: async () => ({ error: '관리자 비밀번호를 확인해요.' }) };
        }
        loggedIn = true;
        return { ok: true, status: 200, json: async () => ({ csrf, expiresAt: '2026-11-16T18:00:00.000Z' }) };
      }
      if (url === '/_api/admin/sites') {
        return { ok: true, status: 200, json: async () => ({ sites }) };
      }
      if (url === `/_api/admin/sites/${encodeURIComponent('민수')}/key` && init.method === 'POST') {
        assert.equal(init.headers['X-CSRF-Token'], csrf);
        sites = sites.map(s => (s.slug === '민수' ? { ...s, owner: 'key' } : s));
        return { ok: true, status: 200, json: async () => ({ slug: '민수', editKey: 'new-key-for-minsu-12345' }) };
      }
      if (url === `/_api/admin/sites/${encodeURIComponent('지영')}` && init.method === 'DELETE') {
        assert.equal(init.headers['X-CSRF-Token'], csrf);
        sites = sites.filter(s => s.slug !== '지영');
        return { ok: true, status: 204, json: async () => ({}) };
      }
      if (url === '/_api/admin/password' && init.method === 'POST') {
        assert.equal(init.headers['X-CSRF-Token'], csrf);
        loggedIn = false;
        return { ok: true, status: 204, json: async () => ({}) };
      }
      if (url === '/_api/admin/logout' && init.method === 'POST') {
        assert.equal(init.headers['X-CSRF-Token'], csrf);
        loggedIn = false;
        return { ok: true, status: 204, json: async () => ({}) };
      }
      throw new Error(`Unexpected admin URL: ${url}`);
    },
  });

  // Allow initial checkInitialSession() microtask to finish
  await new Promise(r => setTimeout(r, 10));
  assert.equal(elements.get('admin-login-box').hidden, false);
  assert.equal(elements.get('admin-main-box').hidden, true);

  // Login with teacher password
  elements.get('admin-password').value = 'teacher-strong-pass';
  await elements.get('admin-login-form').dispatchEvent('submit');

  // Password must be cleared from input and never stored in localStorage
  assert.equal(elements.get('admin-password').value, '');
  assert.equal(storage.size, 0);
  assert.equal(elements.get('admin-login-box').hidden, true);
  assert.equal(elements.get('admin-main-box').hidden, false);
  assert.equal(elements.get('admin-sites-list').children.length, 3);

  // Issue key for legacy site '민수' -> first card's issue-key button
  const firstCardActions = elements.get('admin-sites-list').children[0].children[0].children[1];
  const issueBtn = firstCardActions.children.find(btn => btn.dataset?.action === 'issue-key');
  assert.ok(issueBtn);
  await issueBtn.click();

  assert.equal(elements.get('admin-issued-box').hidden, false);
  assert.equal(elements.get('admin-issued-key').textContent, 'new-key-for-minsu-12345');

  // Delete site '지영' -> second card's delete button
  const secondCardActions = elements.get('admin-sites-list').children[1].children[0].children[1];
  const delBtn = secondCardActions.children.find(btn => btn.dataset?.action === 'delete-site');
  assert.ok(delBtn);
  await delBtn.click();
  assert.equal(elements.get('admin-sites-list').children.length, 2);

  // Change password -> validates >= 10 chars (11-char password allowed), sends X-CSRF-Token, and logs out all sessions
  await elements.get('admin-pw-toggle').click();
  assert.equal(elements.get('admin-pw-box').hidden, false);
  elements.get('admin-pw-current').value = 'teacher-strong-pass';
  elements.get('admin-pw-next').value = 'short1234'; // 9 chars -> rejected
  await elements.get('admin-pw-form').dispatchEvent('submit');
  assert.match(elements.get('admin-pw-status').textContent, /10글자 이상/);

  elements.get('admin-pw-next').value = 'eleven-char'; // 11 chars -> accepted
  await elements.get('admin-pw-form').dispatchEvent('submit');
  assert.equal(elements.get('admin-login-box').hidden, false);
  assert.equal(elements.get('admin-main-box').hidden, true);
  assert.match(elements.get('admin-login-status').textContent, /직접 기억하거나 안전한 곳에 적어 두세요/);
  assert.doesNotMatch(elements.get('admin-login-status').textContent, /키체인/);
});

test('build failure displays student-friendly error, actionable hint, kept existing site link, and safe textContent log', async () => {
  const { elements, stepItems } = createUploadDom({
    fetchImpl: async url => {
      if (url === '/_api/code-check') return { ok: true, status: 200, json: async () => ({ available: true }) };
      if (url === '/_api/code-upload') {
        return {
          ok: true,
          status: 202,
          headers: { get: () => null },
          json: async () => ({
            slug: '민수',
            editKey: 'k1k2k-3k4k5-66666-77777-88888',
            build: { id: 'failjob', status: 'queued', position: 1, statusUrl: '/_api/builds/failjob' },
          }),
        };
      }
      if (url === '/_api/builds/failjob') {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            id: 'failjob',
            slug: '민수',
            status: 'failed',
            error: 'src/App.tsx 파일 14번째 줄 근처에 문법 오류가 있어요.',
            hint: '괄호나 따옴표가 짝이 맞는지 확인하고 다시 올려요.',
            kept: true,
            log: ['src/App.tsx(14,2): error TS1005: ";" expected.', '<script>evil()</script>'],
          }),
        };
      }
      throw new Error(`Unexpected URL: ${url}`);
    },
  });

  elements.get('code').value = 'secret-code';
  elements.get('slug').value = '민수';
  const folderInput = elements.get('folder');
  folderInput.files = [
    { webkitRelativePath: 'broken/package.json', name: 'package.json', size: 200 },
    { webkitRelativePath: 'broken/src/App.tsx', name: 'App.tsx', size: 500 },
  ];
  await folderInput.dispatchEvent('change', { target: folderInput });
  await elements.get('upload').dispatchEvent('submit');

  assert.equal(elements.get('result').hidden, true);
  assert.equal(elements.get('build-fail').hidden, false);
  assert.equal(elements.get('fail-error').textContent, 'src/App.tsx 파일 14번째 줄 근처에 문법 오류가 있어요.');
  assert.equal(elements.get('fail-hint').hidden, false);
  assert.equal(elements.get('fail-kept').hidden, false);
  assert.equal(elements.get('fail-kept-link').href, 'https://alluser.kr/민수/');
  assert.equal(elements.get('fail-log-box').hidden, false);
  assert.match(elements.get('fail-log').textContent, /<script>evil\(\)<\/script>/);
  const queuedStep = stepItems.find(li => li.dataset.step === 'queued');
  assert.equal(queuedStep.dataset.state, 'failed');
});

test('queue full HTTP 503 retries after Retry-After and 404 build status informs user about server restart', async () => {
  let uploadAttempts = 0;
  const { elements } = createUploadDom({
    fetchImpl: async url => {
      if (url === '/_api/code-check') return { ok: true, status: 200, json: async () => ({ available: true }) };
      if (url === '/_api/code-upload') {
        uploadAttempts++;
        if (uploadAttempts === 1) {
          return {
            ok: false,
            status: 503,
            headers: { get: name => (name === 'Retry-After' ? '1' : null) },
            json: async () => ({ error: '자동 빌드를 기다리는 친구가 많아요. 30초 뒤 다시 올려요.' }),
          };
        }
        return {
          ok: true,
          status: 202,
          headers: { get: () => null },
          json: async () => ({
            slug: '민수',
            editKey: 'k1k2k-3k4k5-66666-77777-88888',
            build: { id: 'lostjob', status: 'queued', position: 1, statusUrl: '/_api/builds/lostjob' },
          }),
        };
      }
      if (url === '/_api/builds/lostjob') {
        return {
          ok: false,
          status: 404,
          json: async () => ({ error: 'not found' }),
        };
      }
      throw new Error(`Unexpected URL: ${url}`);
    },
  });

  elements.get('code').value = 'secret-code';
  elements.get('slug').value = '민수';
  const folderInput = elements.get('folder');
  folderInput.files = [
    { webkitRelativePath: 'app/package.json', name: 'package.json', size: 200 },
  ];
  await folderInput.dispatchEvent('change', { target: folderInput });
  await elements.get('upload').dispatchEvent('submit');

  assert.equal(uploadAttempts, 2);
  assert.equal(elements.get('build-fail').hidden, false);
  assert.match(elements.get('fail-error').textContent, /서버가 다시 시작돼서 작업 기록이 없어요/);
});

test('existing HTML/ZIP and paste uploads (HTTP 200 immediate publish) remain compatible', async () => {
  let uploadedFormData = null;
  const { elements, storage } = createUploadDom({
    fetchImpl: async (url, init = {}) => {
      if (url === '/_api/code-check') return { ok: true, status: 200, json: async () => ({ available: true }) };
      if (url === '/_api/code-upload') {
        uploadedFormData = init.body;
        return {
          ok: true,
          status: 200,
          headers: { get: () => null },
          json: async () => ({
            slug: '지영',
            editKey: 'j1y2k-3e4y5-11111-22222-33333',
            url: 'https://alluser.kr/%EC%A7%80%EC%98%81/',
            files: 2,
            entry: 'main.html',
            skipped: ['readme.docx'],
            fixed: ['인코딩을 UTF-8로 정리했어요.'],
            missing: ['missing.png'],
          }),
        };
      }
      throw new Error(`Unexpected URL: ${url}`);
    },
  });

  elements.get('code').value = 'code123';
  elements.get('slug').value = '지영';
  const filesInput = elements.get('files');
  filesInput.files = [
    { name: 'main.html', size: 120 },
    { name: 'archive.zip', size: 800 },
  ];
  await filesInput.dispatchEvent('change', { target: filesInput });
  await elements.get('upload').dispatchEvent('submit');

  assert.ok(uploadedFormData);
  assert.deepEqual(
    uploadedFormData.entries.filter(e => e.name === 'files').map(e => e.filename),
    ['main.html', 'archive.zip'],
  );
  assert.equal(elements.get('result').hidden, false);
  assert.equal(elements.get('link').textContent, 'https://alluser.kr/지영/');
  assert.equal(elements.get('zip').href, '/_api/download/%EC%A7%80%EC%98%81');
  assert.equal(elements.get('entry').textContent, '첫 화면은 main.html 파일로 정했어요.');
  assert.equal(storage.get('upload-slug'), '지영');

  await elements.get('tab-paste').click();
  assert.equal(elements.get('panel-paste').hidden, false);
  elements.get('paste').value = '<!DOCTYPE html><html><body>안녕</body></html>';
  await elements.get('upload').dispatchEvent('submit');
  assert.deepEqual(
    uploadedFormData.entries.filter(e => e.name === 'files').map(e => e.filename),
    ['index.html'],
  );
});

test('end-to-end UI + createApp integration: folder select excludes junk, submits multipart, polls real /_api/builds/:id and publishes site', async t => {
  const dataDir = await fs.mkdtemp(path.join(os.tmpdir(), 'upload-ui-e2e-'));
  const builderCalls = [];
  const builderServer = http.createServer(async (request, response) => {
    const chunks = [];
    for await (const c of request) chunks.push(c);
    builderCalls.push({
      files: unpackBundle(Buffer.concat(chunks)),
      base: decodeURIComponent(request.headers['x-build-base']),
    });
    response.writeHead(200, { 'Content-Type': 'application/x-ndjson' });
    response.write(JSON.stringify({ phase: 'installing' }) + '\n');
    response.write(JSON.stringify({ phase: 'building' }) + '\n');
    response.write(JSON.stringify({ log: '✓ built in 0.8s' }) + '\n');
    const output = [
      { name: 'index.html', data: Buffer.from('<!doctype html><html><body><h1>폴더E2E성공</h1></body></html>') },
    ];
    response.write(JSON.stringify({ done: true, ok: true, output: packBundle(output).toString('base64') }) + '\n');
    response.end();
  });
  await new Promise(r => builderServer.listen(0, '127.0.0.1', r));
  const builderUrl = `http://127.0.0.1:${builderServer.address().port}`;

  const app = await createApp({
    dataDir,
    config: {
      supabaseUrl: 'https://auth.invalid',
      anonKey: 'anon',
      adminToken: 'admin',
      allowedOrigins: ['https://hy.alluser.kr'],
      uploadCode: 'e2e-code',
      build: { builderUrl },
    },
  });
  await new Promise(r => app.server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${app.server.address().port}`;
  t.after(async () => {
    builderServer.closeAllConnections();
    builderServer.close();
    app.server.closeAllConnections();
    await new Promise(r => app.server.close(r));
    await fs.rm(dataDir, { recursive: true, force: true });
  });

  assert.equal((await fetch(`${base}/upload`)).status, 200);
  assert.equal((await fetch(`${base}/upload/style.css`)).status, 200);
  assert.equal((await fetch(`${base}/upload/app.js`)).status, 200);

  const { elements } = createUploadDom({
    formDataImpl: FormData,
    fetchImpl: (route, init) => fetch(base + route, init),
  });

  elements.get('code').value = 'e2e-code';
  elements.get('slug').value = '폴더시험';

  const makeFile = (relPath, content) => {
    const blob = new Blob([content]);
    blob.webkitRelativePath = relPath;
    blob.name = relPath.split('/').pop();
    return blob;
  };

  const folderInput = elements.get('folder');
  folderInput.files = [
    makeFile('my-react/package.json', JSON.stringify({ scripts: { build: 'vite build' }, devDependencies: { vite: '6.0.3' } })),
    makeFile('my-react/index.html', '<!doctype html><div id="root"></div><script type="module" src="/src/main.tsx"></script>'),
    makeFile('my-react/src/main.tsx', 'console.log("hello")'),
    makeFile('my-react/node_modules/pkg/index.js', 'console.log("ignored")'),
    makeFile('my-react/.env', 'SECRET_KEY=never_upload'),
  ];
  await folderInput.dispatchEvent('change', { target: folderInput });

  assert.equal(elements.get('excluded-note').textContent, 'node_modules·.git·숨김 파일 등 2개는 빼고 올려요.');

  await elements.get('upload').dispatchEvent('submit');

  assert.equal(builderCalls.length, 1);
  assert.deepEqual(builderCalls[0].files.map(f => f.name).sort(), ['index.html', 'package.json', 'src/main.tsx']);
  assert.equal(elements.get('result').hidden, false);
  assert.equal(elements.get('link').textContent, 'https://alluser.kr/폴더시험/');

  const served = await fetch(`${base}/${encodeURIComponent('폴더시험')}/`);
  assert.equal(served.status, 200);
  assert.match(await served.text(), /폴더E2E성공/);
});
