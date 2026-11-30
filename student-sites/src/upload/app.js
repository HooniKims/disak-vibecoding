'use strict';
const $ = id => document.getElementById(id);
const status = $('status');
const SLUG = /^[가-힣a-z0-9][가-힣a-z0-9-]{0,18}[가-힣a-z0-9]$/;
const MAX_BYTES = 20 * 1024 * 1024;
const MAX_STATIC_FILES = 300;
const MAX_BUILD_FILES = 1000;
const MAX_RAW_FILES = 1500;
const SITE_KEYS_STORAGE = 'alluser.siteKeys';
const EXCLUDED_NAMES = new Set(['__macosx', 'node_modules', 'thumbs.db', 'desktop.ini']);
const STEP_ORDER = ['uploading', 'queued', 'installing', 'building', 'publishing', 'done'];
const STEP_MESSAGES = {
  uploading: '파일을 올리고 있어요.',
  queued: '차례를 기다려요.',
  installing: '필요한 도구(의존성)를 내려받고 있어요.',
  building: '코드를 웹페이지로 만들고 있어요.',
  publishing: '만든 웹페이지를 주소에 올리고 있어요.',
  done: '올렸어요. 아래 주소를 눌러 확인해요.',
};

let picked = []; // { name, file }
let excludedCount = 0;
let mode = 'files';
let memorySiteKeys = {};

const say = (text, bad = false) => { status.textContent = text; status.classList.toggle('bad', bad); };
const sayMySites = (text, bad = false) => {
  const el = $('my-sites-status');
  if (!el) return;
  el.textContent = text;
  el.classList.toggle('bad', bad);
};
const cleanSlug = value => String(value || '').trim().normalize('NFC').toLowerCase().replace(/\s+/g, '-');
const cleanEditKey = value => String(value || '').trim();
const size = bytes => bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))}KB` : `${(bytes / 1024 / 1024).toFixed(1)}MB`;
const remember = (key, value) => { try { localStorage.setItem(key, value); return true; } catch { return false; } };
const recall = key => { try { return localStorage.getItem(key) || ''; } catch { return ''; } };
const forget = key => { try { localStorage.removeItem?.(key); } catch {} };
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

function loadSiteKeys() {
  const out = { ...memorySiteKeys };
  try {
    const raw = localStorage.getItem(SITE_KEYS_STORAGE);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        for (const [k, v] of Object.entries(parsed)) {
          const s = cleanSlug(k);
          const key = cleanEditKey(v);
          if (s && key) out[s] = key;
        }
      }
    }
  } catch { /* private mode */ }
  memorySiteKeys = out;
  return { ...out };
}

function writeSiteKeys(map) {
  const clean = {};
  for (const [k, v] of Object.entries(map || {})) {
    const s = cleanSlug(k);
    const key = cleanEditKey(v);
    if (s && key) clean[s] = key;
  }
  memorySiteKeys = clean;
  try {
    localStorage.setItem(SITE_KEYS_STORAGE, JSON.stringify(clean));
    return true;
  } catch {
    return false;
  }
}

function getSiteKey(slug) {
  const s = cleanSlug(slug);
  if (!s) return '';
  const map = loadSiteKeys();
  return map[s] || '';
}

function saveSiteKey(slug, key) {
  const s = cleanSlug(slug);
  const k = cleanEditKey(key);
  if (!s || !k) return true;
  const map = loadSiteKeys();
  map[s] = k;
  return writeSiteKeys(map);
}

function formatTime(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  try {
    return d.toLocaleString('ko-KR', { timeZone: 'Asia/Seoul' });
  } catch {
    return d.toISOString();
  }
}

function formatElapsed(seconds) {
  const s = Math.max(0, Math.floor(Number(seconds) || 0));
  return s < 60 ? `${s}초째` : `${Math.floor(s / 60)}분 ${s % 60}초째`;
}

function computeElapsedSec(job, fallbackStartMs) {
  const rawStart = job?.phaseStartedAt || job?.createdAt || '';
  const parsedStart = rawStart ? Date.parse(rawStart) : NaN;
  const startMs = Number.isNaN(parsedStart) ? fallbackStartMs : parsedStart;
  const rawEnd = job?.finishedAt || '';
  const parsedEnd = rawEnd ? Date.parse(rawEnd) : NaN;
  const nowMs = typeof globalThis.__UPLOAD_NOW_MS === 'number' ? globalThis.__UPLOAD_NOW_MS : Date.now();
  const endMs = Number.isNaN(parsedEnd) ? nowMs : parsedEnd;
  return Math.max(0, Math.floor((endMs - startMs) / 1000));
}

function formatLimitHint(step, limits) {
  if (!limits || typeof limits !== 'object') return '';
  if (step === 'installing' && limits.installSeconds) {
    return `최대 ${Math.round(limits.installSeconds / 60)}분까지 걸릴 수 있어요`;
  }
  if (step === 'building' && limits.buildSeconds) {
    return `최대 ${Math.round(limits.buildSeconds / 60)}분까지 걸릴 수 있어요`;
  }
  if (step === 'queued' && limits.waitSeconds) {
    return `최대 ${Math.round(limits.waitSeconds / 60)}분 대기`;
  }
  return '';
}

function normalizePath(raw) {
  if (typeof raw !== 'string') return '';
  const parts = raw
    .normalize('NFC')
    .replace(/\\/g, '/')
    .replace(/^[a-zA-Z]:\//, '')
    .replace(/^(\.?\/)+/, '')
    .replace(/\/{2,}/g, '/')
    .split('/')
    .map(part => part.trim())
    .filter(Boolean);
  if (!parts.length || parts.some(part => part === '.' || part === '..')) return '';
  return parts.join('/');
}

function isExcludedPart(part) {
  if (!part || part === '.' || part === '..') return true;
  if (part.startsWith('.')) return true;
  return EXCLUDED_NAMES.has(part.toLowerCase());
}

function isExcludedPath(name) {
  const clean = normalizePath(name);
  if (!clean) return true;
  return clean.split('/').some(isExcludedPart);
}

function inspectPicked(items) {
  const hasPackageJson = items.some(item => /(^|\/)package\.json$/i.test(item.name));
  const hasPrebuilt = items.some(item => /(^|\/)(dist|build|out)\/index\.html$/i.test(item.name));
  const hasZip = items.some(item => /\.zip$/i.test(item.name));
  const maxFiles = (hasPackageJson || hasZip) ? MAX_BUILD_FILES : MAX_STATIC_FILES;
  const total = items.reduce((sum, item) => sum + (item.file?.size || 0), 0);
  return { hasPackageJson, hasPrebuilt, hasZip, maxFiles, total };
}

// Remembered so a student who comes back only has to drop the new files.
$('code').value = recall('upload-code');
$('slug').value = recall('upload-slug');
$('get-slug').value = recall('upload-slug');

function updateSlugKeyHint() {
  const slug = cleanSlug($('slug').value);
  $('preview').textContent = `alluser.kr/${slug || '내주소'}/`;
  const hintEl = $('slug-key-hint');
  if (!hintEl) return;
  const storedKey = getSiteKey(slug);
  if (slug && storedKey) {
    hintEl.hidden = false;
    hintEl.textContent = '이 브라우저에 수정 키가 기억된 내 주소예요. 바로 덮어써서 고칠 수 있어요.';
  } else {
    hintEl.hidden = true;
    hintEl.textContent = '';
  }
}

$('slug').addEventListener('input', updateSlugKeyHint);
updateSlugKeyHint();

function renderMySitesList(sites = []) {
  const listEl = $('my-sites-list');
  const emptyEl = $('my-sites-empty');
  if (!listEl || !emptyEl) return;
  listEl.textContent = '';
  if (!sites.length) {
    listEl.hidden = true;
    emptyEl.hidden = false;
    return;
  }
  emptyEl.hidden = true;
  listEl.hidden = false;

  for (const site of sites) {
    const li = document.createElement('li');
    li.className = 'site-card';

    const top = document.createElement('div');
    top.className = 'site-card-top';

    const info = document.createElement('div');
    const link = document.createElement('a');
    link.className = 'site-card-title';
    link.href = site.url || `https://alluser.kr/${encodeURIComponent(site.slug)}/`;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    link.textContent = site.slug;
    info.append(link);

    const meta = document.createElement('p');
    meta.className = 'hint site-card-meta';
    const timeText = formatTime(site.updatedAt);
    const displayUrl = site.url ? (() => { try { return decodeURI(site.url); } catch { return site.url; } })() : `https://alluser.kr/${site.slug}/`;
    meta.textContent = timeText ? `${displayUrl} · ${timeText}` : displayUrl;
    info.append(meta);

    const actions = document.createElement('div');
    actions.className = 'site-card-actions';

    const selectBtn = document.createElement('button');
    selectBtn.type = 'button';
    selectBtn.className = 'ghost btn-sm';
    selectBtn.dataset.action = 'select-site';
    selectBtn.dataset.slug = site.slug;
    selectBtn.textContent = '이 주소 고치기';
    selectBtn.addEventListener('click', () => {
      $('slug').value = site.slug;
      $('get-slug').value = site.slug;
      if ($('edit-key')) $('edit-key').value = '';
      updateSlugKeyHint();
      say(`'${site.slug}' 주소를 골랐어요. 새로 고친 파일이나 폴더를 넣고 [올리기]를 눌러요.`);
      $('upload').scrollIntoView?.({ behavior: 'smooth', block: 'start' });
    });
    actions.append(selectBtn);

    const copyKeyBtn = document.createElement('button');
    copyKeyBtn.type = 'button';
    copyKeyBtn.className = 'ghost btn-sm';
    copyKeyBtn.dataset.action = 'copy-site-key';
    copyKeyBtn.dataset.slug = site.slug;
    copyKeyBtn.textContent = '수정 키 복사';
    copyKeyBtn.addEventListener('click', async () => {
      const k = getSiteKey(site.slug);
      if (!k) return;
      try {
        await navigator.clipboard.writeText(k);
        sayMySites(`'${site.slug}' 주소의 수정 키를 복사했어요. 다른 컴퓨터에서 쓸 수 있게 잘 보관해요.`);
      } catch {
        sayMySites(`'${site.slug}' 수정 키: ${k}`);
      }
    });
    actions.append(copyKeyBtn);

    const zipLink = document.createElement('a');
    zipLink.className = 'ghost button btn-sm';
    zipLink.href = `/_api/download/${encodeURIComponent(site.slug)}`;
    zipLink.textContent = '파일 받기(zip)';
    actions.append(zipLink);

    top.append(info, actions);
    li.append(top);
    listEl.append(li);
  }
}

async function refreshMySites() {
  const map = loadSiteKeys();
  const entries = Object.entries(map).slice(0, 20);
  if (!entries.length) {
    renderMySitesList([]);
    return;
  }
  const keys = entries.map(([, k]) => k);
  try {
    const response = await fetch('/_api/my-sites', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ keys }),
    });
    if (!response.ok) return;
    const data = await response.json();
    const sites = Array.isArray(data?.sites) ? data.sites : [];
    const unknown = new Set(Array.isArray(data?.unknown) ? data.unknown : []);
    const nextMap = {};
    for (const site of sites) {
      const key = keys[site.key];
      if (site.slug && key) nextMap[cleanSlug(site.slug)] = key;
    }
    for (let i = 0; i < entries.length; i++) {
      if (!unknown.has(i)) {
        const [slug, key] = entries[i];
        if (!Object.values(nextMap).includes(key)) nextMap[slug] = key;
      }
    }
    writeSiteKeys(nextMap);
    updateSlugKeyHint();
    renderMySitesList(sites);
  } catch {
    // Fallback to locally remembered keys if offline or before server route is hit
    renderMySitesList(entries.map(([slug]) => ({ slug, url: `https://alluser.kr/${slug}/`, updatedAt: '' })));
  }
}

if ($('import-key-form')) {
  $('import-key-form').addEventListener('submit', async event => {
    event.preventDefault();
    const input = $('import-key');
    const key = cleanEditKey(input?.value);
    if (!key) {
      sayMySites('불러올 수정 키를 입력해요.', true);
      input?.focus();
      return;
    }
    if ($('import-key-submit')) $('import-key-submit').disabled = true;
    sayMySites('수정 키를 확인하고 있어요…');
    try {
      const response = await fetch('/_api/my-sites', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ keys: [key] }),
      });
      const data = await response.json();
      if (!response.ok) throw Error(data.error || '수정 키를 확인하지 못했어요.');
      const sites = Array.isArray(data.sites) ? data.sites : [];
      if (!sites.length) {
        sayMySites('이 수정 키와 맞는 사이트가 없어요. 키를 다시 확인하거나 선생님께 새 수정 키를 받아요.', true);
        return;
      }
      const matched = sites[0];
      const savedOk = saveSiteKey(matched.slug, key);
      input.value = '';
      $('slug').value = matched.slug;
      $('get-slug').value = matched.slug;
      remember('upload-slug', matched.slug);
      updateSlugKeyHint();
      await refreshMySites();
      sayMySites(
        savedOk
          ? `'${matched.slug}' 사이트를 불러왔어요! 이제 아래에서 바로 고쳐 올릴 수 있어요.`
          : `'${matched.slug}' 사이트를 확인했어요. (브라우저 자동 저장은 꺼져 있어 이번 화면에서만 유지돼요)`,
      );
    } catch (error) {
      sayMySites(error instanceof TypeError ? '연결을 확인하고 다시 시도해요.' : error.message, true);
    } finally {
      if ($('import-key-submit')) $('import-key-submit').disabled = false;
    }
  });
}

if ($('clear-my-info')) {
  $('clear-my-info').addEventListener('click', () => {
    memorySiteKeys = {};
    forget(SITE_KEYS_STORAGE);
    forget('upload-code');
    forget('upload-slug');
    try { localStorage.setItem(SITE_KEYS_STORAGE, '{}'); } catch {}
    $('code').value = '';
    $('slug').value = '';
    $('get-slug').value = '';
    if ($('edit-key')) $('edit-key').value = '';
    if ($('import-key')) $('import-key').value = '';
    if ($('issued-key-box')) $('issued-key-box').hidden = true;
    if ($('issued-key-value')) $('issued-key-value').textContent = '';
    updateSlugKeyHint();
    renderMySitesList([]);
    sayMySites('이 브라우저에 저장된 내 사이트 목록과 수정 키를 모두 지웠어요.');
  });
}

if ($('copy-edit-key')) {
  $('copy-edit-key').addEventListener('click', async () => {
    const key = $('issued-key-value')?.textContent || '';
    if (!key) return;
    try {
      await navigator.clipboard.writeText(key);
      say('수정 키를 복사했어요. 메모장에 꼭 붙여 넣어 보관해요.');
    } catch {
      say('수정 키를 직접 선택해서 복사해 두세요.');
    }
  });
}

void refreshMySites();

function setMode(next) {
  mode = next;
  for (const name of ['files', 'paste']) {
    $(`tab-${name}`).setAttribute('aria-selected', String(name === next));
    $(`panel-${name}`).hidden = name !== next;
  }
}
$('tab-files').addEventListener('click', () => setMode('files'));
$('tab-paste').addEventListener('click', () => { setMode('paste'); $('paste').focus(); });

function render() {
  $('chosen').hidden = !picked.length && !excludedCount;
  const { hasPackageJson, hasPrebuilt, maxFiles, total } = inspectPicked(picked);
  $('count').textContent = `고른 파일 ${picked.length}개 · ${picked.length ? size(total) : '0KB'}`;

  const badge = $('project-badge');
  if (badge) {
    if (hasPackageJson) {
      badge.hidden = false;
      badge.textContent = hasPrebuilt
        ? '이미 빌드된 결과물(dist/build/out)이 있는 프로젝트예요. 바로 게시해요.'
        : 'React·Vite 등 빌드 프로젝트(package.json)를 찾았어요. 올리면 자동으로 도구를 설치하고 웹페이지로 만들어요.';
    } else {
      badge.hidden = true;
      badge.textContent = '';
    }
  }

  const excludedNote = $('excluded-note');
  if (excludedNote) {
    if (excludedCount > 0) {
      excludedNote.hidden = false;
      excludedNote.textContent = `node_modules·.git·숨김 파일 등 ${excludedCount}개는 빼고 올려요.`;
    } else {
      excludedNote.hidden = true;
      excludedNote.textContent = '';
    }
  }

  const list = $('list');
  list.textContent = '';
  for (const item of picked.slice(0, 60)) {
    const li = document.createElement('li');
    li.textContent = item.name;
    list.append(li);
  }
  if (picked.length > 60) {
    const li = document.createElement('li');
    li.textContent = `… 그리고 ${picked.length - 60}개 더`;
    list.append(li);
  }
  if (total > MAX_BYTES) {
    say('파일 전체 크기가 20MB를 넘어요. 큰 그림이나 영상을 빼요.', true);
  } else if (picked.length > MAX_RAW_FILES || picked.length > maxFiles) {
    say(hasPackageJson
      ? `빌드할 원본은 ${MAX_BUILD_FILES}개 파일까지 올릴 수 있어요. 필요 없는 파일을 빼고 다시 골라요.`
      : `파일은 ${MAX_STATIC_FILES}개까지 올릴 수 있어요. 파일 수를 줄여요.`, true);
  } else if (picked.length) {
    say('');
  }
}

function add(items, skipped = 0) {
  excludedCount += skipped;
  for (const item of items) {
    if (!item?.name || isExcludedPath(item.name)) {
      excludedCount += 1;
      continue;
    }
    const clean = normalizePath(item.name);
    picked = picked.filter(old => old.name !== clean);
    picked.push({ name: clean, file: item.file });
  }
  render();
}

const fromInput = input => [...input.files].map(file => ({ name: file.webkitRelativePath || file.name, file }));
$('pick-files').addEventListener('click', () => $('files').click());
$('pick-folder').addEventListener('click', () => $('folder').click());
for (const id of ['files', 'folder']) {
  $(id).addEventListener('change', event => {
    add(fromInput(event.target));
    event.target.value = '';
  });
}
$('clear').addEventListener('click', () => {
  picked = [];
  excludedCount = 0;
  render();
  say('');
});

function walk(entry) {
  return new Promise((resolve, reject) => {
    const entryName = (entry.name || '').normalize('NFC').trim();
    if (entryName && isExcludedPart(entryName)) {
      resolve({ files: [], skipped: 1 });
      return;
    }
    if (entry.isFile) {
      entry.file(file => {
        const rawPath = (entry.fullPath || entry.name || file.name || '').replace(/^\//, '');
        if (isExcludedPath(rawPath)) resolve({ files: [], skipped: 1 });
        else resolve({ files: [{ name: normalizePath(rawPath), file }], skipped: 0 });
      }, reject);
      return;
    }
    const reader = entry.createReader();
    const files = [];
    let skipped = 0;
    const next = () => reader.readEntries(async entries => {
      if (!entries.length) { resolve({ files, skipped }); return; }
      try {
        for (const child of entries) {
          const sub = await walk(child);
          files.push(...sub.files);
          skipped += sub.skipped;
        }
        next();
      } catch (error) { reject(error); }
    }, reject);
    next();
  });
}

const drop = $('drop');
for (const type of ['dragenter', 'dragover']) drop.addEventListener(type, event => { event.preventDefault(); drop.classList.add('over'); });
for (const type of ['dragleave', 'drop']) drop.addEventListener(type, () => drop.classList.remove('over'));
for (const type of ['dragover', 'drop']) window.addEventListener(type, event => event.preventDefault());
drop.addEventListener('drop', async event => {
  event.preventDefault();
  if ($('submit').disabled) return;
  const items = [...(event.dataTransfer?.items || [])].filter(item => item.kind === 'file');
  const captured = items.map(item => ({ entry: item.webkitGetAsEntry?.(), file: item.getAsFile?.() }));
  const fallback = [...(event.dataTransfer?.files || [])];
  $('submit').disabled = true;
  try {
    const found = [];
    let skipped = 0;
    if (captured.length) {
      for (const { entry, file } of captured) {
        if (entry) {
          const walked = await walk(entry);
          found.push(...walked.files);
          skipped += walked.skipped;
        } else if (file) {
          found.push({ name: file.webkitRelativePath || file.name, file });
        }
      }
    } else {
      found.push(...fallback.map(file => ({ name: file.webkitRelativePath || file.name, file })));
    }
    add(found, skipped);
  } catch {
    say('폴더를 읽지 못했어요. [폴더 고르기]를 눌러 다시 골라요.', true);
  } finally {
    $('submit').disabled = false;
  }
  setMode('files');
});
drop.addEventListener('keydown', event => {
  if (event.target === drop && (event.key === 'Enter' || event.key === ' ')) {
    event.preventDefault();
    $('files').click();
  }
});

function formatQueueDetail(job) {
  const position = Number(job?.position) || 0;
  const ahead = typeof job?.ahead === 'number' ? job.ahead : (position > 1 ? position - 1 : 0);
  if (ahead > 0) {
    return `앞에 ${ahead}개가 먼저 만들어지고 있어요.${position > 0 ? ` (대기 ${position}번째)` : ''}`;
  }
  if (position === 1) {
    return '다음 차례예요. 곧 만들기를 시작해요.';
  }
  return job?.message || STEP_MESSAGES.queued;
}

function updateUploadBar({ visible = true, indeterminate = false, percent = 0, loaded = 0, total = 0, serverChecking = false } = {}) {
  const wrap = $('upload-progress-wrap');
  const bar = $('upload-bar');
  const label = $('upload-bar-label');
  const pctEl = $('upload-bar-pct');
  if (!wrap || !bar || !label || !pctEl) return;
  wrap.hidden = !visible;
  if (!visible) return;
  if (indeterminate) {
    bar.removeAttribute('value');
    bar.removeAttribute('aria-valuenow');
    label.textContent = '파일을 올리고 있어요…';
    pctEl.textContent = loaded > 0 ? `${size(loaded)} 전송 중` : '전송 중';
    return;
  }
  const clamped = Math.max(0, Math.min(100, Math.round(percent)));
  bar.value = clamped;
  bar.setAttribute('aria-valuenow', String(clamped));
  if (serverChecking || clamped >= 100) {
    label.textContent = '파일 전송 완료 · 서버가 파일을 확인하고 있어요';
    pctEl.textContent = '100% · 서버 확인 중';
  } else {
    label.textContent = `파일을 올리고 있어요 (${clamped}%)`;
    pctEl.textContent = total > 0 ? `${clamped}% (${size(loaded)} / ${size(total)})` : `${clamped}%`;
  }
}

function setStep(activeStep, { position = 0, detail = '', elapsedText = '', failed = false, log = [] } = {}) {
  const box = $('build-progress');
  const stepsEl = $('build-steps');
  if (!box || !stepsEl) return;
  box.hidden = false;
  const activeIdx = STEP_ORDER.indexOf(activeStep);
  for (const li of stepsEl.querySelectorAll('li[data-step]')) {
    const step = li.dataset.step;
    const idx = STEP_ORDER.indexOf(step);
    if (step === 'queued') {
      li.textContent = (activeStep === 'queued' && position > 0) ? `대기(${position}번째)` : '대기';
    }
    if (idx < activeIdx) {
      li.dataset.state = 'done';
    } else if (idx === activeIdx) {
      li.dataset.state = failed ? 'failed' : (activeStep === 'done' ? 'done' : 'active');
    } else {
      delete li.dataset.state;
    }
  }
  const elapsedEl = $('build-elapsed');
  if (elapsedEl) {
    if (elapsedText) {
      elapsedEl.hidden = false;
      elapsedEl.textContent = elapsedText;
    } else {
      elapsedEl.hidden = true;
      elapsedEl.textContent = '';
    }
  }
  const detailEl = $('build-detail');
  if (detailEl) detailEl.textContent = detail || STEP_MESSAGES[activeStep] || '';
  const logBox = $('build-log-box');
  const logEl = $('build-log');
  if (logBox && logEl) {
    if (Array.isArray(log) && log.length && !failed) {
      logBox.hidden = false;
      logEl.textContent = log.join('\n');
    } else {
      logBox.hidden = true;
      logEl.textContent = '';
    }
  }
}

function hideBuildPanels() {
  updateUploadBar({ visible: false });
  if ($('issued-key-box')) $('issued-key-box').hidden = true;
  if ($('issued-key-warning')) $('issued-key-warning').hidden = true;
  if ($('build-progress')) $('build-progress').hidden = true;
  if ($('build-elapsed')) { $('build-elapsed').hidden = true; $('build-elapsed').textContent = ''; }
  if ($('build-fail')) $('build-fail').hidden = true;
  if ($('build-log-box')) { $('build-log-box').hidden = true; $('build-log').textContent = ''; }
  if ($('fail-log-box')) { $('fail-log-box').hidden = true; $('fail-log').textContent = ''; }
}

function showIssuedKey(editKey, savedOk = true) {
  const box = $('issued-key-box');
  const valEl = $('issued-key-value');
  const warnEl = $('issued-key-warning');
  if (!box || !valEl || !editKey) return;
  valEl.textContent = editKey;
  if (warnEl) warnEl.hidden = Boolean(savedOk);
  box.hidden = false;
}

function showBuildFailure(job, slug) {
  const failBox = $('build-fail');
  if (!failBox) return;
  failBox.hidden = false;
  $('fail-error').textContent = job?.error || '웹페이지를 만들지 못했어요. 잠시 뒤 다시 시도해요.';
  const hintEl = $('fail-hint');
  if (job?.hint) {
    hintEl.hidden = false;
    hintEl.textContent = job.hint;
  } else {
    hintEl.hidden = true;
    hintEl.textContent = '';
  }
  const keptEl = $('fail-kept');
  const keptLink = $('fail-kept-link');
  if (job?.kept) {
    const keptUrl = job.url || `https://alluser.kr/${slug}/`;
    keptEl.hidden = false;
    keptLink.href = keptUrl;
    try { keptLink.textContent = decodeURI(keptUrl); } catch { keptLink.textContent = keptUrl; }
  } else {
    keptEl.hidden = true;
  }
  const logBox = $('fail-log-box');
  const logEl = $('fail-log');
  if (Array.isArray(job?.log) && job.log.length) {
    logBox.hidden = false;
    logEl.textContent = job.log.join('\n');
  } else {
    logBox.hidden = true;
    logEl.textContent = '';
  }
}

function showResult(result, slug, code, isBuilt = false) {
  remember('upload-code', code);
  remember('upload-slug', slug);
  $('get-slug').value = slug;
  updateSlugKeyHint();
  const url = result.url || `https://alluser.kr/${slug}/`;
  $('link').href = url;
  try { $('link').textContent = decodeURI(url); } catch { $('link').textContent = url; }
  $('zip').href = `/_api/download/${encodeURIComponent(slug)}`;
  const count = typeof result.files === 'number' ? result.files : picked.length;
  $('entry').textContent = result.entry && result.entry !== 'index.html'
    ? `첫 화면은 ${result.entry} 파일로 정했어요.`
    : isBuilt
      ? `프로젝트를 빌드해서 파일 ${count}개를 올렸어요.`
      : `파일 ${count}개를 올렸어요.`;
  for (const key of ['fixed', 'missing']) {
    const lines = Array.isArray(result[key]) ? result[key].filter(line => typeof line === 'string') : [];
    $(key).hidden = !lines.length;
    $(`${key}-list`).textContent = '';
    for (const line of lines) {
      const li = document.createElement('li');
      li.textContent = line;
      $(`${key}-list`).append(li);
    }
  }
  const skipped = Array.isArray(result.skipped) ? result.skipped : [];
  $('skipped').hidden = !skipped.length;
  $('skipped-list').textContent = '';
  for (const name of skipped) {
    const li = document.createElement('li');
    li.textContent = name;
    $('skipped-list').append(li);
  }
  $('result').hidden = false;
  say('올렸어요. 아래 주소를 눌러 확인해요.');
  $('result').scrollIntoView?.({ behavior: 'smooth', block: 'center' });
  void refreshMySites();
}

function uploadWithProgress(url, headers, body, expectedBytes) {
  updateUploadBar({ visible: true, indeterminate: false, percent: 0, loaded: 0, total: expectedBytes });
  setStep('uploading', { detail: '파일을 서버로 전송하고 있어요. (0%)' });

  if (typeof XMLHttpRequest === 'function') {
    return new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open('POST', url, true);
      for (const [k, v] of Object.entries(headers || {})) {
        if (v !== undefined && v !== null && v !== '') xhr.setRequestHeader(k, v);
      }
      if (xhr.upload) {
        xhr.upload.onprogress = event => {
          if (event && event.lengthComputable && event.total > 0) {
            const pct = Math.min(100, Math.round((event.loaded / event.total) * 100));
            const serverChecking = pct >= 100;
            updateUploadBar({ visible: true, indeterminate: false, percent: pct, loaded: event.loaded, total: event.total, serverChecking });
            if (serverChecking) {
              const msg = '서버가 파일을 확인하고 있어요.';
              setStep('uploading', { detail: msg });
              say(msg);
            } else {
              const msg = `파일을 올리고 있어요… ${pct}% (${size(event.loaded)} / ${size(event.total)})`;
              setStep('uploading', { detail: msg });
              say(msg);
            }
          } else {
            const loaded = event?.loaded || 0;
            updateUploadBar({ visible: true, indeterminate: true, loaded });
            const msg = loaded > 0 ? `파일을 올리고 있어요… (${size(loaded)} 전송 중)` : '파일을 올리고 있어요…';
            setStep('uploading', { detail: msg });
            say(msg);
          }
        };
        xhr.upload.onload = () => {
          updateUploadBar({ visible: true, indeterminate: false, percent: 100, loaded: expectedBytes, total: expectedBytes, serverChecking: true });
          const msg = '서버가 파일을 확인하고 있어요.';
          setStep('uploading', { detail: msg });
          say(msg);
        };
      }
      xhr.onload = () => {
        let data = {};
        try { data = JSON.parse(xhr.responseText || '{}'); } catch {}
        resolve({
          ok: xhr.status >= 200 && xhr.status < 300,
          status: xhr.status,
          headers: { get: name => xhr.getResponseHeader?.(name) ?? null },
          data,
        });
      };
      xhr.onerror = () => reject(new TypeError('network error'));
      xhr.onabort = () => reject(new TypeError('aborted'));
      xhr.ontimeout = () => reject(new TypeError('timeout'));
      xhr.send(body);
    });
  }

  return fetch(url, { method: 'POST', headers, body }).then(async response => {
    updateUploadBar({ visible: true, indeterminate: false, percent: 100, loaded: expectedBytes, total: expectedBytes, serverChecking: true });
    const data = await response.json();
    return { ok: response.ok, status: response.status, headers: response.headers, data };
  });
}

async function pollBuild(build, slug, code, editKey) {
  updateUploadBar({ visible: false });
  const statusUrl = build.statusUrl || `/_api/builds/${encodeURIComponent(build.id)}`;
  const pollMs = Number(globalThis.__UPLOAD_POLL_MS) || 2000;
  const fallbackStartMs = typeof globalThis.__UPLOAD_NOW_MS === 'number' ? globalThis.__UPLOAD_NOW_MS : Date.now();
  const pollHeaders = {
    ...(editKey ? { 'X-Edit-Key': editKey } : {}),
    ...(code ? { 'X-Upload-Code': code } : {}),
  };
  let currentStep = build.status || 'queued';
  let transientErrors = 0;

  const formatElapsedBadge = (step, job) => {
    const elapsedSec = computeElapsedSec(job, fallbackStartMs);
    const limitHint = formatLimitHint(step, job?.limits);
    return limitHint ? `${formatElapsed(elapsedSec)} · ${limitHint}` : formatElapsed(elapsedSec);
  };

  const initialDetail = currentStep === 'queued' ? formatQueueDetail(build) : (build.message || STEP_MESSAGES[currentStep]);
  setStep(currentStep, {
    position: build.position || 1,
    detail: initialDetail,
    elapsedText: formatElapsedBadge(currentStep, build),
    log: build.log || [],
  });
  say(initialDetail);

  while (true) {
    await sleep(pollMs);
    let response;
    try {
      response = await fetch(statusUrl, { headers: pollHeaders });
    } catch {
      transientErrors += 1;
      if (transientErrors <= 6) {
        const retryMsg = '연결이 잠깐 흔들렸어요. 작업이 실패한 것은 아니니 상태를 다시 확인하고 있어요…';
        if ($('build-detail')) $('build-detail').textContent = retryMsg;
        say(retryMsg);
        continue;
      }
      throw new TypeError('network error');
    }

    if (response.status === 404) {
      const lostMsg = '서버가 다시 시작돼서 작업 기록이 없어요. 다시 올려요.';
      setStep(currentStep, { detail: lostMsg, failed: true });
      showBuildFailure({ error: lostMsg, hint: '기존에 게시된 사이트는 그대로 있어요. 폴더를 다시 올려 주세요.', kept: false, log: [] }, slug);
      say(lostMsg, true);
      return;
    }

    if (response.status >= 500) {
      transientErrors += 1;
      if (transientErrors <= 6) {
        const retryMsg = '연결이 잠깐 흔들렸어요. 작업이 실패한 것은 아니니 상태를 다시 확인하고 있어요…';
        if ($('build-detail')) $('build-detail').textContent = retryMsg;
        say(retryMsg);
        continue;
      }
    }

    let job = {};
    try { job = await response.json(); } catch {}
    if (!response.ok) {
      throw Error(job.error || '빌드 상태를 확인하지 못했어요.');
    }
    transientErrors = 0;

    if (job.status === 'done') {
      const totalSec = computeElapsedSec({ createdAt: job.createdAt, finishedAt: job.finishedAt }, fallbackStartMs);
      setStep('done', {
        detail: '웹페이지 만들기가 끝났어요!',
        elapsedText: `총 ${totalSec}초 걸렸어요`,
        log: job.log || [],
      });
      showResult(job, slug, code, true);
      return;
    }
    if (job.status === 'failed') {
      const errText = job.error || '웹페이지를 만들지 못했어요.';
      const totalSec = computeElapsedSec({ createdAt: job.createdAt, finishedAt: job.finishedAt }, fallbackStartMs);
      setStep(currentStep === 'done' ? 'building' : currentStep, {
        detail: errText,
        elapsedText: `${formatElapsed(totalSec)}`,
        failed: true,
        log: job.log || [],
      });
      showBuildFailure(job, slug);
      say(errText, true);
      return;
    }
    currentStep = STEP_ORDER.includes(job.status) ? job.status : currentStep;
    const detail = currentStep === 'queued' ? formatQueueDetail(job) : (job.message || STEP_MESSAGES[currentStep] || '');
    setStep(currentStep, {
      position: job.position || 0,
      detail,
      elapsedText: formatElapsedBadge(currentStep, job),
      log: job.log || [],
    });
    say(detail);
  }
}

function checkFailureMessage(check) {
  if (check?.reason === 'needs_key') {
    return '이미 있는 주소예요. 내가 만든 주소라면 수정 키를 입력하고, 새 페이지라면 다른 주소 이름을 정해요.';
  }
  if (check?.reason === 'legacy') {
    return '이전에 올린 주소예요. 선생님께 수정 키를 받아서 입력하면 다시 고칠 수 있어요.';
  }
  if (check?.reason === 'account') {
    return '수업 계정으로 만든 주소예요. 교실 화면의 [내 웹페이지 올리기]에서 다시 올려요.';
  }
  return check?.error || '이미 다른 사람이 쓰는 주소예요. 다른 주소 이름을 정해요.';
}

$('upload').addEventListener('submit', async event => {
  event.preventDefault();
  if ($('submit').disabled) return;
  const code = $('code').value.trim();
  const slug = cleanSlug($('slug').value);
  if (!code) { say('업로드 코드를 적어요.', true); $('code').focus(); return; }
  if (!SLUG.test(slug)) { say('내 주소는 한글·영어 소문자·숫자·-로 2~20글자를 적어요.', true); $('slug').focus(); return; }
  let sending;
  let expectedBytes = 0;
  let isBuildCandidate = false;
  if (mode === 'paste') {
    const text = $('paste').value.trim();
    if (!text) { say('코드를 붙여 넣어요.', true); $('paste').focus(); return; }
    if (!text.includes('<')) { say('웹페이지 코드가 아닌 것 같아요. <!DOCTYPE html>로 시작하는 코드를 붙여 넣어요.', true); return; }
    const blob = new Blob([text], { type: 'text/plain' });
    sending = [{ name: 'index.html', file: blob }];
    expectedBytes = blob.size || text.length;
  } else {
    if (!picked.length) { say('올릴 파일을 넣어요. 코드만 있다면 [코드만 있어요]를 눌러요.', true); return; }
    const { hasPackageJson, hasPrebuilt, maxFiles, total } = inspectPicked(picked);
    if (total > MAX_BYTES) { say('파일 전체 크기가 20MB를 넘어요. 큰 그림이나 영상을 빼요.', true); return; }
    if (picked.length > MAX_RAW_FILES || picked.length > maxFiles) {
      say(hasPackageJson
        ? `빌드할 원본은 ${MAX_BUILD_FILES}개 파일까지 올릴 수 있어요. 필요 없는 파일을 빼고 다시 골라요.`
        : `파일은 ${MAX_STATIC_FILES}개까지 올릴 수 있어요. 파일 수를 줄여요.`, true);
      return;
    }
    isBuildCandidate = hasPackageJson && !hasPrebuilt;
    sending = picked;
    expectedBytes = total;
  }

  const typedKey = cleanEditKey($('edit-key')?.value);
  let activeKey = typedKey || getSiteKey(slug);

  $('submit').disabled = true;
  document.body.dataset.busy = 'true';
  $('result').hidden = true;
  hideBuildPanels();
  say('주소를 확인하고 파일을 올릴 준비를 하고 있어요.');
  try {
    const headers = {
      'X-Upload-Code': code,
      ...(activeKey ? { 'X-Edit-Key': activeKey } : {}),
    };
    const checked = await fetch('/_api/code-check', {
      method: 'POST',
      headers: { ...headers, 'Content-Type': 'application/json' },
      body: JSON.stringify({ slug }),
    });
    const check = await checked.json();
    if (!checked.ok) throw Error(check.error);
    if (!check.available) {
      if (['needs_key', 'legacy'].includes(check.reason) && $('edit-key')) {
        $('edit-key').focus();
      }
      throw Error(checkFailureMessage(check));
    }

    const buildBody = () => {
      const body = new FormData();
      body.append('slug', slug);
      for (const item of sending) body.append('files', item.file, item.name);
      return body;
    };

    let response;
    let result;
    const retryScale = Number(globalThis.__UPLOAD_RETRY_SCALE_MS) || 1000;
    for (let attempt = 0; attempt <= 3; attempt++) {
      response = await uploadWithProgress('/_api/code-upload', headers, buildBody(), expectedBytes);
      result = response.data;
      if (response.status === 503 && attempt < 3) {
        const retryAfter = Math.max(1, Math.min(60, Number(response.headers?.get?.('Retry-After')) || 30));
        const waitMsg = `${result.error || '자동 빌드를 기다리는 친구가 많아요.'} (${retryAfter}초 뒤 자동으로 다시 시도해요 ${attempt + 1}/3)`;
        updateUploadBar({ visible: false });
        setStep('queued', { detail: waitMsg });
        say(waitMsg);
        await sleep(retryAfter * retryScale);
        continue;
      }
      break;
    }

    if (!response.ok) {
      updateUploadBar({ visible: false });
      if (['needs_key', 'legacy'].includes(result?.reason) && $('edit-key')) {
        $('edit-key').focus();
      }
      if (isBuildCandidate && response.status !== 409) {
        setStep('uploading', { detail: result.error || '올리지 못했어요.', failed: true });
        showBuildFailure({ error: result.error, hint: result.hint || null, kept: Boolean(result.kept), log: result.log || [] }, slug);
      }
      throw Error(result.error || checkFailureMessage(result));
    }

    if (result?.editKey) {
      activeKey = result.editKey;
      const savedOk = saveSiteKey(slug, result.editKey);
      showIssuedKey(result.editKey, savedOk);
      if ($('edit-key')) $('edit-key').value = '';
      updateSlugKeyHint();
    } else if (activeKey) {
      saveSiteKey(slug, activeKey);
      if ($('edit-key')) $('edit-key').value = '';
      updateSlugKeyHint();
    }

    if (response.status === 202 || result?.build) {
      await pollBuild(result.build, slug, code, activeKey);
      return;
    }

    updateUploadBar({ visible: false });
    if (isBuildCandidate) {
      setStep('done', { detail: '웹페이지 게시가 끝났어요!' });
    } else if ($('build-progress')) {
      $('build-progress').hidden = true;
    }
    showResult(result, slug, code, false);
  } catch (error) {
    updateUploadBar({ visible: false });
    say(error instanceof TypeError ? '연결을 확인하고 다시 올려요.' : error.message || '올리지 못했어요. 잠시 뒤 다시 올려요.', true);
  } finally {
    $('submit').disabled = false;
    document.body.dataset.busy = 'false';
  }
});

$('copy').addEventListener('click', async () => {
  try {
    let address = $('link').href;
    try { address = decodeURI(address); } catch {}
    await navigator.clipboard.writeText(address);
    say('주소를 복사했어요.');
  } catch {
    say('주소를 길게 누르거나 선택해서 복사해요.');
  }
});

$('get').addEventListener('submit', async event => {
  event.preventDefault();
  const out = $('get-status');
  const slug = cleanSlug($('get-slug').value);
  out.classList.remove('bad');
  if (!SLUG.test(slug)) { out.textContent = '주소 이름을 확인해요.'; out.classList.add('bad'); return; }
  const address = `/_api/download/${encodeURIComponent(slug)}`;
  try {
    const found = await fetch(address, { method: 'HEAD' });
    if (!found.ok) { out.textContent = '이 주소의 페이지가 없어요. 주소 이름을 확인해요.'; out.classList.add('bad'); return; }
    out.textContent = 'zip 파일을 받고 있어요. 내려받기 폴더를 확인해요.';
    location.href = address;
  } catch {
    out.textContent = '연결을 확인하고 다시 해요.';
    out.classList.add('bad');
  }
});
