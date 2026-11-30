'use strict';
const $ = id => document.getElementById(id);
const status = $('status');
const SLUG = /^[가-힣a-z0-9][가-힣a-z0-9-]{0,18}[가-힣a-z0-9]$/;
const MAX_BYTES = 20 * 1024 * 1024;
const JUNK = /(^|\/)(__MACOSX|node_modules|Thumbs\.db|desktop\.ini|\.[^/]+)(\/|$)/;
let picked = []; // { name, file }
let mode = 'files';

const say = (text, bad = false) => { status.textContent = text; status.classList.toggle('bad', bad); };
const cleanSlug = value => value.trim().normalize('NFC').toLowerCase().replace(/\s+/g, '-');
const size = bytes => bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))}KB` : `${(bytes / 1024 / 1024).toFixed(1)}MB`;
const remember = (key, value) => { try { localStorage.setItem(key, value); } catch { /* private mode */ } };
const recall = key => { try { return localStorage.getItem(key) || ''; } catch { return ''; } };

// Remembered so a student who comes back only has to drop the new files.
$('code').value = recall('upload-code');
$('slug').value = recall('upload-slug');
$('get-slug').value = recall('upload-slug');
const showAddress = () => { $('preview').textContent = `alluser.kr/${cleanSlug($('slug').value) || '내주소'}/`; };
$('slug').addEventListener('input', showAddress);
showAddress();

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
  $('chosen').hidden = !picked.length;
  const total = picked.reduce((sum, item) => sum + item.file.size, 0);
  $('count').textContent = `고른 파일 ${picked.length}개 · ${size(total)}`;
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
  if (total > MAX_BYTES) say('파일 전체 크기가 20MB를 넘어요. 큰 그림이나 영상을 빼요.', true);
  else if (picked.length) say('');
}
function add(items) {

  for (const item of items) {
    if (!item.name || JUNK.test(item.name)) continue;
    picked = picked.filter(old => old.name !== item.name);
    picked.push(item);
  }
  render();
}
const fromInput = input => [...input.files].map(file => ({ name: file.webkitRelativePath || file.name, file }));
$('pick-files').addEventListener('click', () => $('files').click());
$('pick-folder').addEventListener('click', () => $('folder').click());
for (const id of ['files', 'folder']) $(id).addEventListener('change', event => { add(fromInput(event.target)); event.target.value = ''; });
$('clear').addEventListener('click', () => { picked = []; render(); say(''); });

// Dropped folders arrive as directory entries and are walked here.
function walk(entry) {
  return new Promise((resolve, reject) => {
    if (entry.isFile) {
      entry.file(file => resolve([{ name: entry.fullPath.replace(/^\//, ''), file }]), reject);
      return;
    }
    const reader = entry.createReader();
    const found = [];
    const next = () => reader.readEntries(async entries => {
      if (!entries.length) { resolve(found); return; }
      try { for (const child of entries) found.push(...await walk(child)); next(); } catch (error) { reject(error); }
    }, reject);
    next();
  });
}
const drop = $('drop');
for (const type of ['dragenter', 'dragover']) drop.addEventListener(type, event => { event.preventDefault(); drop.classList.add('over'); });
for (const type of ['dragleave', 'drop']) drop.addEventListener(type, () => drop.classList.remove('over'));
// A file dropped next to the box must not replace this page.
for (const type of ['dragover', 'drop']) window.addEventListener(type, event => event.preventDefault());
drop.addEventListener('drop', async event => {
  event.preventDefault();
  if ($('submit').disabled) return;
  const items = [...(event.dataTransfer.items || [])].filter(item => item.kind === 'file');
  const captured = items.map(item => ({ entry: item.webkitGetAsEntry?.(), file: item.getAsFile() }));
  const fallback = [...event.dataTransfer.files];
  $('submit').disabled = true;
  try {
    const found = [];
    if (captured.length) {
      for (const {entry,file} of captured) {
        if (entry) found.push(...await walk(entry));
        else if (file) found.push({name:file.name,file});
      }
    } else found.push(...fallback.map(file => ({name:file.name,file})));
    add(found);
  } catch { say('폴더를 읽지 못했어요. 폴더 선택으로 다시 골라요.', true); }
  finally { $('submit').disabled = false; }
  setMode('files');
});
drop.addEventListener('keydown', event => { if (event.target === drop && (event.key === 'Enter' || event.key === ' ')) { event.preventDefault(); $('files').click(); } });

$('upload').addEventListener('submit', async event => {
  event.preventDefault();
  if ($('submit').disabled) return;
  const code = $('code').value.trim();
  const slug = cleanSlug($('slug').value);
  if (!code) { say('업로드 코드를 적어요.', true); $('code').focus(); return; }
  if (!SLUG.test(slug)) { say('내 주소는 한글·영어 소문자·숫자·-로 2~20글자를 적어요.', true); $('slug').focus(); return; }
  let sending;
  if (mode === 'paste') {
    const text = $('paste').value.trim();
    if (!text) { say('코드를 붙여 넣어요.', true); $('paste').focus(); return; }
    if (!text.includes('<')) { say('웹페이지 코드가 아닌 것 같아요. <!DOCTYPE html>로 시작하는 코드를 붙여 넣어요.', true); return; }
    sending = [{ name: 'index.html', file: new Blob([text], { type: 'text/plain' }) }];
  } else {
    if (!picked.length) { say('올릴 파일을 넣어요. 코드만 있다면 [코드만 있어요]를 눌러요.', true); return; }
    if (picked.reduce((sum, item) => sum + item.file.size, 0) > MAX_BYTES) { say('파일 전체 크기가 20MB를 넘어요. 큰 그림이나 영상을 빼요.', true); return; }
    sending = picked;
  }
  $('submit').disabled = true;
  document.body.dataset.busy = 'true';
  $('result').hidden = true;
  say('올리고 있어요. 잠시 기다려요.');
  try {
    const headers = { 'X-Upload-Code': code };
    const checked = await fetch('/_api/code-check', { method: 'POST', headers: { ...headers, 'Content-Type': 'application/json' }, body: JSON.stringify({ slug }) });
    const check = await checked.json();
    if (!checked.ok) throw Error(check.error);
    if (!check.available) throw Error('수업 계정으로 만든 주소예요. 다른 주소를 정해요.');
    const body = new FormData();
    body.append('slug', slug);
    for (const item of sending) body.append('files', item.file, item.name);
    const response = await fetch('/_api/code-upload', { method: 'POST', headers, body });
    const result = await response.json();
    if (!response.ok) throw Error(result.error);
    remember('upload-code', code);
    remember('upload-slug', slug);
    $('get-slug').value = slug;
    $('link').href = result.url;
    $('link').textContent = decodeURI(result.url);
    $('zip').href = `/_api/download/${encodeURIComponent(slug)}`;
    $('entry').textContent = result.entry && result.entry !== 'index.html' ? `첫 화면은 ${result.entry} 파일로 정했어요.` : `파일 ${result.files}개를 올렸어요.`;
    for (const key of ['fixed', 'missing']) {
      const lines = Array.isArray(result[key]) ? result[key].filter(line => typeof line === 'string') : [];
      $(key).hidden = !lines.length;
      $(`${key}-list`).textContent = '';
      for (const line of lines) { const li = document.createElement('li'); li.textContent = line; $(`${key}-list`).append(li); }
    }
    const skipped = result.skipped || [];
    $('skipped').hidden = !skipped.length;
    $('skipped-list').textContent = '';
    for (const name of skipped) { const li = document.createElement('li'); li.textContent = name; $('skipped-list').append(li); }
    $('result').hidden = false;
    say('올렸어요. 아래 주소를 눌러 확인해요.');
    $('result').scrollIntoView({ behavior: 'smooth', block: 'center' });
  } catch (error) {
    say(error instanceof TypeError ? '연결을 확인하고 다시 올려요.' : error.message || '올리지 못했어요. 잠시 뒤 다시 올려요.', true);
  } finally {
    $('submit').disabled = false;
    document.body.dataset.busy = 'false';
  }
});

$('copy').addEventListener('click', async () => {
  try { await navigator.clipboard.writeText($('link').href); say('주소를 복사했어요.'); }
  catch { say('주소를 길게 누르거나 선택해서 복사해요.'); }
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
  } catch { out.textContent = '연결을 확인하고 다시 해요.'; out.classList.add('bad'); }
});
