'use strict';
const $ = id => document.getElementById(id);

let csrfToken = '';
let allSites = [];

function setStatus(id, text, bad = false) {
  const el = $(id);
  if (!el) return;
  el.textContent = text;
  el.classList.toggle('bad', bad);
}

function formatTime(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return String(iso);
  try {
    return d.toLocaleString('ko-KR', { timeZone: 'Asia/Seoul' });
  } catch {
    return d.toISOString();
  }
}

function ownerLabel(owner) {
  if (owner === 'key') return { text: '수정 키 보호', cls: 'badge-success' };
  if (owner === 'legacy') return { text: '기존 코드 (키 미발급)', cls: 'badge-warn' };
  if (owner === 'account') return { text: '수업 계정', cls: 'badge-neutral' };
  return { text: String(owner || '기타'), cls: 'badge-neutral' };
}

function showLoggedOut(message = '', bad = false) {
  csrfToken = '';
  allSites = [];
  $('admin-main-box').hidden = true;
  $('admin-login-box').hidden = false;
  $('admin-issued-box').hidden = true;
  $('admin-issued-key').textContent = '';
  $('admin-pw-box').hidden = true;
  $('admin-password').value = '';
  if (message) setStatus('admin-login-status', message, bad);
}

function showLoggedIn(session) {
  csrfToken = session.csrf || '';
  $('admin-login-box').hidden = true;
  $('admin-main-box').hidden = false;
  setStatus('admin-login-status', '');
  if (session.expiresAt) {
    $('admin-session-info').textContent = `세션 만료: ${formatTime(session.expiresAt)}`;
  } else {
    $('admin-session-info').textContent = '';
  }
}

function renderSites() {
  const query = ($('admin-search').value || '').trim().normalize('NFC').toLowerCase();
  const filter = $('admin-filter').value || 'all';
  const filtered = allSites.filter(site => {
    if (filter !== 'all' && site.owner !== filter) return false;
    if (query && !String(site.slug || '').toLowerCase().includes(query)) return false;
    return true;
  });

  $('admin-site-count').textContent = `전체 ${allSites.length}개`;
  const listEl = $('admin-sites-list');
  listEl.textContent = '';
  $('admin-empty').hidden = filtered.length > 0;

  for (const site of filtered) {
    const li = document.createElement('li');
    li.className = 'site-card';

    const top = document.createElement('div');
    top.className = 'site-card-top';

    const info = document.createElement('div');
    const titleLink = document.createElement('a');
    titleLink.className = 'site-card-title';
    titleLink.href = site.url || `/${encodeURIComponent(site.slug)}/`;
    titleLink.target = '_blank';
    titleLink.rel = 'noopener noreferrer';
    titleLink.textContent = site.slug;
    info.append(titleLink);

    const badges = document.createElement('span');
    badges.className = 'site-card-badges';
    const own = ownerLabel(site.owner);
    const ownBadge = document.createElement('span');
    ownBadge.className = `badge ${own.cls}`;
    ownBadge.textContent = own.text;
    badges.append(ownBadge);

    if (site.spa) {
      const spaBadge = document.createElement('span');
      spaBadge.className = 'badge';
      spaBadge.textContent = '빌드 앱(SPA)';
      badges.append(spaBadge);
    }
    info.append(badges);

    const meta = document.createElement('p');
    meta.className = 'hint site-card-meta';
    const cleanUrl = site.url ? (() => { try { return decodeURI(site.url); } catch { return site.url; } })() : `alluser.kr/${site.slug}/`;
    meta.textContent = `${cleanUrl} · 마지막 수정 ${formatTime(site.updatedAt)}`;
    info.append(meta);

    const actions = document.createElement('div');
    actions.className = 'site-card-actions';

    const zipLink = document.createElement('a');
    zipLink.className = 'ghost button btn-sm';
    zipLink.href = `/_api/download/${encodeURIComponent(site.slug)}`;
    zipLink.textContent = '파일 받기(zip)';
    actions.append(zipLink);

    if (site.owner !== 'account') {
      const keyBtn = document.createElement('button');
      keyBtn.type = 'button';
      keyBtn.className = 'ghost btn-sm';
      keyBtn.dataset.action = 'issue-key';
      keyBtn.dataset.slug = site.slug;
      keyBtn.textContent = site.owner === 'legacy' ? '수정 키 발급' : '수정 키 재발급';
      keyBtn.addEventListener('click', () => issueSiteKey(site.slug));
      actions.append(keyBtn);
    }

    const delBtn = document.createElement('button');
    delBtn.type = 'button';
    delBtn.className = 'btn-danger btn-sm';
    delBtn.dataset.action = 'delete-site';
    delBtn.dataset.slug = site.slug;
    delBtn.textContent = '삭제';
    delBtn.addEventListener('click', () => removeSite(site.slug));
    actions.append(delBtn);

    top.append(info, actions);
    li.append(top);
    listEl.append(li);
  }
}

async function loadSites() {
  try {
    const response = await fetch('/_api/admin/sites', { headers: { Accept: 'application/json' } });
    if (response.status === 401) {
      showLoggedOut('로그인이 만료됐어요. 다시 로그인해요.', true);
      return;
    }
    const data = await response.json();
    if (!response.ok) throw Error(data.error || '사이트 목록을 불러오지 못했어요.');
    allSites = Array.isArray(data.sites) ? data.sites : [];
    renderSites();
  } catch (error) {
    setStatus('admin-status', error.message || '목록을 불러오지 못했어요.', true);
  }
}

async function issueSiteKey(slug) {
  setStatus('admin-status', `${slug} 주소의 새 수정 키를 만들고 있어요…`);
  try {
    const response = await fetch(`/_api/admin/sites/${encodeURIComponent(slug)}/key`, {
      method: 'POST',
      headers: { 'X-CSRF-Token': csrfToken },
    });
    if (response.status === 401) {
      showLoggedOut('로그인이 만료됐어요. 다시 로그인해요.', true);
      return;
    }
    const data = await response.json();
    if (!response.ok) throw Error(data.error || '수정 키를 발급하지 못했어요.');
    $('admin-issued-slug').textContent = data.slug || slug;
    $('admin-issued-key').textContent = data.editKey || '';
    $('admin-issued-box').hidden = false;
    setStatus('admin-status', `${slug} 주소의 새 수정 키를 발급했어요.`);
    await loadSites();
  } catch (error) {
    setStatus('admin-status', error.message || '수정 키를 발급하지 못했어요.', true);
  }
}

async function removeSite(slug) {
  const confirmed = typeof globalThis.confirm === 'function'
    ? globalThis.confirm(`정말 '${slug}' 사이트를 삭제할까요? 삭제하면 되돌릴 수 없어요.`)
    : true;
  if (!confirmed) return;
  setStatus('admin-status', `${slug} 사이트를 삭제하고 있어요…`);
  try {
    const response = await fetch(`/_api/admin/sites/${encodeURIComponent(slug)}`, {
      method: 'DELETE',
      headers: { 'X-CSRF-Token': csrfToken },
    });
    if (response.status === 401) {
      showLoggedOut('로그인이 만료됐어요. 다시 로그인해요.', true);
      return;
    }
    if (response.status !== 204 && !response.ok) {
      let err = '삭제하지 못했어요.';
      try { err = (await response.json()).error || err; } catch {}
      throw Error(err);
    }
    setStatus('admin-status', `'${slug}' 사이트를 삭제했어요.`);
    await loadSites();
  } catch (error) {
    setStatus('admin-status', error.message || '삭제하지 못했어요.', true);
  }
}

$('admin-login-form').addEventListener('submit', async event => {
  event.preventDefault();
  const password = $('admin-password').value;
  if (!password) {
    setStatus('admin-login-status', '관리자 비밀번호를 입력해요.', true);
    $('admin-password').focus();
    return;
  }
  $('admin-login-submit').disabled = true;
  setStatus('admin-login-status', '로그인을 확인하고 있어요…');
  try {
    const response = await fetch('/_api/admin/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password }),
    });
    const data = await response.json();
    if (!response.ok) throw Error(data.error || '로그인하지 못했어요.');
    $('admin-password').value = '';
    showLoggedIn({ loggedIn: true, csrf: data.csrf, expiresAt: data.expiresAt });
    await loadSites();
  } catch (error) {
    setStatus('admin-login-status', error instanceof TypeError ? '연결을 확인하고 다시 시도해요.' : error.message, true);
  } finally {
    $('admin-login-submit').disabled = false;
  }
});

$('admin-logout').addEventListener('click', async () => {
  try {
    await fetch('/_api/admin/logout', {
      method: 'POST',
      headers: { 'X-CSRF-Token': csrfToken },
    });
  } catch {}
  showLoggedOut('로그아웃했어요.');
});

$('admin-refresh').addEventListener('click', () => {
  setStatus('admin-status', '목록을 새로 불러왔어요.');
  void loadSites();
});

$('admin-search').addEventListener('input', renderSites);
$('admin-filter').addEventListener('change', renderSites);

$('admin-copy-key').addEventListener('click', async () => {
  const key = $('admin-issued-key').textContent;
  if (!key) return;
  try {
    await navigator.clipboard.writeText(key);
    setStatus('admin-status', '새 수정 키를 복사했어요. 학생에게 전달해 주세요.');
  } catch {
    setStatus('admin-status', '수정 키를 직접 선택해서 복사해 주세요.');
  }
});

$('admin-close-key').addEventListener('click', () => {
  $('admin-issued-box').hidden = true;
  $('admin-issued-key').textContent = '';
});

$('admin-pw-toggle').addEventListener('click', () => {
  const box = $('admin-pw-box');
  box.hidden = !box.hidden;
  setStatus('admin-pw-status', '');
});

$('admin-pw-cancel').addEventListener('click', () => {
  $('admin-pw-box').hidden = true;
  $('admin-pw-current').value = '';
  $('admin-pw-next').value = '';
  setStatus('admin-pw-status', '');
});

$('admin-pw-form').addEventListener('submit', async event => {
  event.preventDefault();
  const current = $('admin-pw-current').value;
  const next = $('admin-pw-next').value;
  if (!current) {
    setStatus('admin-pw-status', '현재 비밀번호를 입력해요.', true);
    $('admin-pw-current').focus();
    return;
  }
  if (!next || next.length < 10) {
    setStatus('admin-pw-status', '새 비밀번호는 10글자 이상으로 정해요.', true);
    $('admin-pw-next').focus();
    return;
  }
  $('admin-pw-submit').disabled = true;
  try {
    const response = await fetch('/_api/admin/password', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrfToken },
      body: JSON.stringify({ current, next }),
    });
    if (response.status === 204 || response.ok) {
      $('admin-pw-current').value = '';
      $('admin-pw-next').value = '';
      showLoggedOut('비밀번호를 바꿨어요. 모든 기기에서 로그아웃되었으니 새 비밀번호로 다시 로그인해요. 바꾼 비밀번호는 직접 기억하거나 안전한 곳에 적어 두세요.');
      return;
    }
    const data = await response.json();
    throw Error(data.error || '비밀번호를 바꾸지 못했어요.');
  } catch (error) {
    setStatus('admin-pw-status', error.message || '비밀번호를 바꾸지 못했어요.', true);
  } finally {
    $('admin-pw-submit').disabled = false;
  }
});

async function checkInitialSession() {
  try {
    const response = await fetch('/_api/admin/session', { headers: { Accept: 'application/json' } });
    if (!response.ok) { showLoggedOut(); return; }
    const session = await response.json();
    if (session && session.loggedIn) {
      showLoggedIn(session);
      await loadSites();
    } else {
      showLoggedOut();
    }
  } catch {
    showLoggedOut();
  }
}

void checkInitialSession();
