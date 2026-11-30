// Staging/prod check for site ownership + teacher admin. Never prints secrets, keys or the password.
// usage: node verify-own.mjs <BASE> <secrets.json> <pwfile> [--password-cycle] [--build] [--legacy-key <slug>]
import fs from 'node:fs/promises';
import path from 'node:path';
const [BASE, secretsFile, pwFile] = process.argv.slice(2);
const flags = process.argv.slice(5);
const { code } = JSON.parse(await fs.readFile(secretsFile, 'utf8'));
const PASSWORD = (await fs.readFile(pwFile, 'utf8')).replace(/\r?\n$/, '');
await fs.rm(pwFile, { force: true }); // used once, removed at once
const report = { base: BASE, at: new Date().toISOString(), checks: {} };
const ok = (name, value, detail) => { report.checks[name] = detail === undefined ? Boolean(value) : { pass: Boolean(value), ...detail }; };
const stamp = Date.now().toString(36).slice(-4);
const form = (slug, files) => { const b = new FormData(); b.append('slug', slug); for (const [n, d] of Object.entries(files)) b.append('files', new Blob([d]), n); return b; };
const codeUpload = (slug, files, key) => fetch(`${BASE}/_api/code-upload`, { method: 'POST', headers: { 'X-Upload-Code': code, ...(key ? { 'X-Edit-Key': key } : {}) }, body: form(slug, files) });
const login = async (password, ip) => {
  const r = await fetch(`${BASE}/_api/admin/login`, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(ip ? { 'X-Real-IP': ip } : {}) }, body: JSON.stringify({ password }) });
  if (r.status !== 200) return { status: r.status };
  const cookie = r.headers.get('set-cookie'); const { csrf } = await r.json();
  return { status: 200, cookie, get: { Cookie: cookie.split(';')[0] }, mut: { Cookie: cookie.split(';')[0], 'X-CSRF-Token': csrf } };
};

// 1) Home lists nothing; admin page has no data; public sites still open.
const admin = await login(PASSWORD);
ok('admin_login_with_user_password', admin.status === 200, { status: admin.status });
ok('cookie_flags', /HttpOnly/.test(admin.cookie) && /Secure/.test(admin.cookie) && /SameSite=Strict/.test(admin.cookie));
const list = (await (await fetch(`${BASE}/_api/admin/sites`, { headers: admin.get })).json()).sites;
const counts = list.reduce((a, s) => (a[s.owner] = (a[s.owner] || 0) + 1, a), {});
ok('admin_list', Array.isArray(list), { total: list.length, byOwner: counts });
const home = await (await fetch(`${BASE}/`)).text();
ok('home_has_no_site_names', list.every(s => !home.includes(s.slug) && !home.includes(encodeURIComponent(s.slug))), { checked: list.length });
const adminHtml = await (await fetch(`${BASE}/admin`)).text();
ok('admin_page_has_no_site_names', list.every(s => !adminHtml.includes(`/${s.slug}/`)));
const opened = await Promise.all(list.map(async s => (await fetch(`${BASE}/${encodeURIComponent(s.slug)}/`)).status));
ok('all_sites_public_200', opened.every(s => s === 200), { statuses: [...new Set(opened)] });
ok('no_admin_without_session', (await fetch(`${BASE}/_api/admin/sites`)).status === 401);
ok('wrong_password_401', (await login('definitely-wrong-pw', '10.77.0.1')).status === 401);
ok('upload_code_is_not_admin_password', (await login(code, '10.77.0.2')).status === 401);

// 2) Student keys.
const slug = `zz키시험${stamp}`;
const created = await codeUpload(slug, { 'index.html': '<h1>first</h1>' });
const key = (await created.json()).editKey;
ok('new_site_gets_key', created.status === 200 && /^[a-z0-9]{5}(-[a-z0-9]{5}){4}$/.test(key || ''));
const noKey = await codeUpload(slug, { 'index.html': '<h1>x</h1>' });
ok('reupload_without_key_409', noKey.status === 409 && (await noKey.json()).reason === 'needs_key');
ok('reupload_with_key_200', (await codeUpload(slug, { 'index.html': '<h1>second</h1>' }, key)).status === 200);
ok('served_new_content', /second/.test(await (await fetch(`${BASE}/${encodeURIComponent(slug)}/`)).text()));
const mine = await (await fetch(`${BASE}/_api/my-sites`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ keys: [key, 'zzzzz-zzzzz-zzzzz-zzzzz-zzzzz'] }) })).json();
ok('my_sites_only_own', mine.sites.length === 1 && mine.sites[0].slug === slug && mine.unknown[0] === 1);
const check = async (s, k) => (await fetch(`${BASE}/_api/code-check`, { method: 'POST', headers: { 'X-Upload-Code': code, 'Content-Type': 'application/json', ...(k ? { 'X-Edit-Key': k } : {}) }, body: JSON.stringify({ slug: s }) })).json();
ok('code_check_new_and_mine', (await check(`zz빈${stamp}`)).available === true && (await check(slug, key)).mine === true);
const legacy = list.find(s => s.owner === 'legacy');
if (legacy) {
  const lc = await check(legacy.slug);
  ok('legacy_site_blocked_for_code', lc.available === false && lc.reason === 'legacy', { slug: legacy.slug });
  const bypass = await codeUpload(legacy.slug, { 'index.html': 'x' });
  ok('legacy_site_upload_409', bypass.status === 409);
}

// 3) Teacher issues a key for the test site (key site), old key stops working.
const issued = await fetch(`${BASE}/_api/admin/sites/${encodeURIComponent(slug)}/key`, { method: 'POST', headers: admin.mut });
const newKey = (await issued.json()).editKey;
ok('admin_issue_key', issued.status === 200 && newKey && newKey !== key);
ok('old_key_dead_after_issue', (await codeUpload(slug, { 'index.html': 'x' }, key)).status === 409);
ok('new_key_works', (await codeUpload(slug, { 'index.html': '<h1>third</h1>' }, newKey)).status === 200);
ok('csrf_required', (await fetch(`${BASE}/_api/admin/sites/${encodeURIComponent(slug)}`, { method: 'DELETE', headers: admin.get })).status === 403);
if (flags.includes('--legacy-key')) {
  const target = flags[flags.indexOf('--legacy-key') + 1];
  const r = await fetch(`${BASE}/_api/admin/sites/${encodeURIComponent(target)}/key`, { method: 'POST', headers: admin.mut });
  const k = (await r.json()).editKey;
  ok('legacy_key_issue', r.status === 200);
  ok('legacy_upload_with_issued_key', (await codeUpload(target, { 'index.html': '<h1>legacy handed over</h1>' }, k)).status === 200);
}

// 4) Real build with a key (status readable only with the key).
if (flags.includes('--build')) {
  const root = '/Volumes/exDisk/AI-Work/261019_디싹_바이브코딩/student-sites/fixtures/vite-react-ts';
  const files = {};
  const walk = async (d, p) => { for (const e of await fs.readdir(d, { withFileTypes: true })) { const f = path.join(d, e.name); if (e.isDirectory()) await walk(f, `${p}${e.name}/`); else files[`app/${p}${e.name}`] = await fs.readFile(f); } };
  await walk(root, '');
  const bslug = `zz빌드키${stamp}`;
  const started = Date.now();
  const r = await (await codeUpload(bslug, files)).json();
  ok('build_202_with_key', Boolean(r.build?.id && r.editKey));
  ok('build_status_needs_key', (await fetch(`${BASE}/_api/builds/${r.build.id}`, { headers: { 'X-Upload-Code': code } })).status === 404);
  let s;
  for (;;) { s = await (await fetch(`${BASE}/_api/builds/${r.build.id}`, { headers: { 'X-Edit-Key': r.editKey } })).json(); if (['done', 'failed'].includes(s.status)) break; await new Promise(x => setTimeout(x, 1000)); }
  ok('real_build_done', s.status === 'done', { seconds: Math.round((Date.now() - started) / 1000), status: s.status });
  ok('built_route_200', (await fetch(`${BASE}/${encodeURIComponent(bslug)}/about`)).status === 200);
  report.cleanup = [bslug];
}

// 5) Password change cycle (staging only): all sessions end, then restore the user's password.
if (flags.includes('--password-cycle')) {
  const other = await login(PASSWORD);
  const temp = `tmp-${crypto.randomUUID()}`;
  const change = async (s, current, next) => (await fetch(`${BASE}/_api/admin/password`, { method: 'POST', headers: { ...s.mut, 'Content-Type': 'application/json' }, body: JSON.stringify({ current, next }) })).status;
  ok('change_password_204', await change(admin, PASSWORD, temp) === 204);
  ok('all_sessions_ended', (await fetch(`${BASE}/_api/admin/sites`, { headers: other.get })).status === 401 && (await fetch(`${BASE}/_api/admin/sites`, { headers: admin.get })).status === 401);
  ok('old_password_rejected', (await login(PASSWORD, '10.77.0.3')).status === 401);
  const t = await login(temp, '10.77.0.4');
  ok('restore_user_password', t.status === 200 && await change(t, temp, PASSWORD) === 204);
  const back = await login(PASSWORD, '10.77.0.5');
  ok('user_password_works_again', back.status === 200);
  Object.assign(admin, back);
}

// Clean up only the test addresses made by this run.
for (const s of [slug, ...(report.cleanup || [])]) report.checks[`cleanup_${s}`] = (await fetch(`${BASE}/_api/admin/sites/${encodeURIComponent(s)}`, { method: 'DELETE', headers: admin.mut })).status === 204;
ok('logout_204', (await fetch(`${BASE}/_api/admin/logout`, { method: 'POST', headers: admin.mut })).status === 204);
report.allPass = Object.values(report.checks).every(v => v === true || v?.pass === true);
console.log(JSON.stringify(report, null, 1));
