import * as fs from 'node:fs/promises';
import { constants } from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { HttpError, validateSlug, safePath } from './validation.js';
import { ownerType } from './site-keys.js';

const conflict = (message, reason) => Object.assign(new HttpError(409, message), { reason });
export const CODE_CONFLICT = {
  key: '이미 다른 사람이 쓰는 주소예요. 내 주소라면 이 주소의 수정 키를 넣어요.',
  legacy: '예전에 공통 코드로 만든 주소예요. 선생님께 이 주소의 수정 키를 받아 넣어요.',
  account: '수업 계정으로 만든 주소예요. 교실 화면의 [내 웹페이지 올리기]에서 다시 올려요.',
};

export const siteUrl = slug => `https://alluser.kr/${slug}/`;
const missing = error => error.code === 'ENOENT';
const targetPattern = /^\.\.\/\.releases\/[0-9a-f-]{36}$/;

export async function createStore(dataDir, { guardError = () => new HttpError(409, '더 나중에 올린 파일이 있어요.') } = {}) {
  const root = path.resolve(dataDir);
  const sites = path.join(root, 'sites');
  const releases = path.join(root, '.releases');
  const staging = path.join(root, '.staging');
  const ownerFile = path.join(root, 'owners.json');
  const journalFile = path.join(root, '.transaction.json');
  for (const dir of [root, sites, releases, staging]) await fs.mkdir(dir, { recursive: true });
  let owners;
  try { owners = JSON.parse(await fs.readFile(ownerFile, 'utf8')); }
  catch (error) { if (!missing(error)) throw error; owners = {}; }
  if (!owners || typeof owners !== 'object' || Array.isArray(owners)) throw new Error('Invalid owner storage');
  Object.setPrototypeOf(owners, null);
  for (const [slug, user] of Object.entries(owners)) {
    if (validateSlug(slug) !== slug) throw new Error('Noncanonical owner storage');
    if (typeof user !== 'string' || !user) throw new Error('Invalid owner storage');
  }
  let queue = Promise.resolve();
  function exclusive(work) {
    const result = queue.then(work);
    queue = result.catch(() => {});
    return result;
  }
  async function writeJson(destination, value) {
    const temporary = `${destination}.${randomUUID()}.tmp`;
    try {
      const handle = await fs.open(temporary, 'wx', 0o600);
      try { await handle.writeFile(JSON.stringify(value, null, 2) + '\n'); await handle.sync(); }
      finally { await handle.close(); }
      await fs.rename(temporary, destination);
    } finally { await fs.rm(temporary, { force: true }); }
  }
  async function pointer(slug) {
    try {
      const target = await fs.readlink(path.join(sites, slug));
      if (!targetPattern.test(target)) throw new Error('Invalid site pointer');
      return target;
    } catch (error) { if (missing(error)) return null; throw error; }
  }
  function setOwner(slug, user) {
    if (user === null) delete owners[slug];
    else owners[slug] = user;
  }
  async function recover() {
    let journal;
    try { journal = JSON.parse(await fs.readFile(journalFile, 'utf8')); }
    catch (error) { if (missing(error)) return; throw error; }
    journal.slug = validateSlug(journal.slug);
    if (![journal.before, journal.after].every(value => value === null || typeof value === 'string') ||
        ![journal.oldTarget, journal.newTarget].every(value => value === null || targetPattern.test(value))) {
      throw new Error('Invalid transaction storage');
    }
    const current = await pointer(journal.slug);
    if (current !== journal.newTarget && current !== journal.oldTarget) throw new Error('Inconsistent transaction storage');
    // The single atomic rename/unlink is the commit point, including after a crash.
    setOwner(journal.slug, current === journal.newTarget ? journal.after : journal.before);
    await writeJson(ownerFile, owners);
    await fs.rm(journalFile, { force: true });
  }
  await recover();
  if (new Set(Object.values(owners)).size !== Object.keys(owners).length) throw new Error('Duplicate owner storage');
  // Only startup garbage collection: no other server process may share this volume.
  const active = new Set();
  for (const slug of Object.keys(owners)) {
    const target = await pointer(slug);
    if (!target) throw new Error('Missing site pointer');
    active.add(path.basename(target));
    const stat = await fs.lstat(path.join(releases, path.basename(target)));
    if (!stat.isDirectory() || stat.isSymbolicLink()) throw new Error('Invalid site directory');
  }
  const siteEntries = await fs.readdir(sites);
  // Validate all pointers before garbage collection: a missing owners.json must
  // never make existing published releases look like disposable orphan uploads.
  for (const entry of siteEntries) {
    if (!entry.startsWith('.swap-') && !Object.hasOwn(owners, entry.normalize('NFC'))) throw new Error('Unowned site pointer');
  }
  for (const entry of await fs.readdir(releases)) {
    if (!active.has(entry)) await fs.rm(path.join(releases, entry), { recursive: true, force: true });
  }
  for (const entry of await fs.readdir(staging)) await fs.rm(path.join(staging, entry), { recursive: true, force: true });
  for (const entry of siteEntries) if (entry.startsWith('.swap-')) await fs.rm(path.join(sites, entry), { force: true });
  if (!(await fs.stat(ownerFile).catch(() => null))) await writeJson(ownerFile, owners);

  const ownerKeys = user => typeof user === 'string' ? [user] : [...new Set([user.key, user.legacy].filter(Boolean))];
  const canonicalOwner = user => typeof user === 'string' ? user : user.key;
  // Code uploads ({code:true, key, fresh}): an existing address needs its edit key (key = "key:<sha256>");
  // a new address gets the fresh key. Returns the owner the upload will publish as.
  function codeOwner(slug, user) {
    if (!Object.hasOwn(owners, slug)) {
      if (typeof user.fresh !== 'string') throw conflict(CODE_CONFLICT.key, 'needs_key');
      return user.fresh;
    }
    const owner = owners[slug], type = ownerType(owner);
    if (type === 'key' && user.key === owner) return owner;
    throw conflict(CODE_CONFLICT[type], type === 'key' ? 'needs_key' : type);
  }
  function checkOwner(slug, user) {
    if (typeof user === 'object' && user?.code === true) return codeOwner(slug, user);
    // 11/16: 수업 계정이 공통 코드 주소를 덮어쓰던 예외는 없앴어요. 수정 키 주소·예전 코드 주소도 계정 주인과 달라요.
    // 같은 팀 친구가 올린 주소도 다시 올릴 수 있어요(server.js addMates가 확인). 다른 팀 주소는 막아요.
    if (Object.hasOwn(owners, slug) && typeof user !== 'string' && Array.isArray(user.mates) && user.mates.includes(owners[slug])) return;
    const keys = ownerKeys(user);
    if (Object.hasOwn(owners, slug) && !keys.includes(owners[slug])) {
      throw new HttpError(409, '다른 팀이 쓰는 주소예요. 다른 이름을 골라요.');
    }
    const previous = Object.keys(owners).find(key => keys.includes(owners[key]));
    if (typeof user !== 'string' && !user.student && !previous) throw new HttpError(403, '수업 화면에서 다시 로그인해요.');
    if (previous && previous !== slug) throw new HttpError(409, `이미 ${previous} 주소가 있어요. 같은 주소에 다시 올려요.`);
  }
  async function switchSite(slug, user, newTarget) {
    const oldTarget = await pointer(slug);
    const journal = { slug, before: owners[slug] ?? null, after: user, oldTarget, newTarget };
    const swap = path.join(sites, `.swap-${randomUUID()}`);
    await writeJson(journalFile, journal);
    try {
      setOwner(slug, user);
      await writeJson(ownerFile, owners);
      if (newTarget) {
        await fs.symlink(newTarget, swap, 'dir');
        await fs.rename(swap, path.join(sites, slug));
      } else {
        await fs.unlink(path.join(sites, slug));
      }
    } catch (error) {
      await recover();
      throw error;
    } finally { await fs.rm(swap, { force: true }); }
    // Once switched, cleanup failure must not turn a committed upload into a failure.
    // The journal can safely be replayed on restart, or before the next mutation.
    await fs.rm(journalFile, { force: true }).catch(() => {});
    if (oldTarget) await fs.rm(path.resolve(sites, oldTarget), { recursive: true, force: true }).catch(() => {});
  }

  return {
    ownerOf: slug => exclusive(() => owners[validateSlug(slug)] ?? null),
    // 올리기와 같은 규칙으로 답해요(11/14: 다시 올리기 규칙을 풀면서 맞춤).
    available: (slug, user) => exclusive(() => { slug = validateSlug(slug); if (!user) return !Object.hasOwn(owners, slug); try { checkOwner(slug, user); return true; } catch { return false; } }),
    /** For /_api/code-check: may this code upload (with or without a key) publish here? */
    codeStatus: (slug, user) => exclusive(() => {
      slug = validateSlug(slug);
      // A check never creates anything: an empty address is available (the upload itself gets the fresh key).
      try { codeOwner(slug, { ...user, fresh: 'check' }); return { available: true, mine: Object.hasOwn(owners, slug), reason: null }; }
      catch (error) { if (error.reason) return { available: false, mine: false, reason: error.reason }; throw error; }
    }),
    /** Sites whose edit key hash is in the list (student "my sites"). */
    sitesForKeys: hashes => exclusive(async () => {
      const bySlug = new Map(Object.entries(owners).map(([slug, owner]) => [owner, slug]));
      const result = [];
      for (const [index, hash] of hashes.entries()) {
        const slug = hash && ownerType(hash) === 'key' ? bySlug.get(hash) : undefined;
        if (!slug) continue;
        const stat = await fs.stat(path.resolve(sites, await pointer(slug)));
        result.push({ key: index, slug, url: siteUrl(slug), updatedAt: stat.mtime.toISOString() });
      }
      return result;
    }),
    /** Teacher: replace the edit key of a code site (legacy or key). Account sites keep their owner. */
    setKey: (slug, owner) => exclusive(async () => {
      slug = validateSlug(slug);
      await recover();
      if (!Object.hasOwn(owners, slug)) throw new HttpError(404, '이 주소의 페이지가 없어요.');
      if (ownerType(owners[slug]) === 'account') throw conflict('수업 계정으로 만든 주소라 수정 키를 만들 수 없어요. 학생이 교실 화면에서 올려요.', 'account');
      if (ownerType(owner) !== 'key' || Object.values(owners).includes(owner)) throw new Error('Invalid key owner');
      const before = owners[slug];
      owners[slug] = owner;
      try { await writeJson(ownerFile, owners); } catch (error) { owners[slug] = before; throw error; }
    }),
    me: user => exclusive(() => {
      const keys = ownerKeys(user);
      const slug = Object.keys(owners).find(key => keys.includes(owners[key]));
      return slug ? { slug, url: siteUrl(slug) } : null;
    }),
    checkOwner: (slug, user) => exclusive(() => checkOwner(validateSlug(slug), user)),
    publish: async (slug, user, files, { spa = false, guard } = {}) => {
      slug = validateSlug(slug);
      const version = randomUUID();
      const temporary = path.join(staging, version);
      const release = path.join(releases, version);
      await fs.mkdir(temporary);
      try {
        for (const file of files) {
          const destination = path.join(temporary, safePath(file.name));
          await fs.mkdir(path.dirname(destination), { recursive: true });
          await fs.writeFile(destination, file.data, { flag: 'wx', mode: 0o644 });
        }
        // Server-only marker (dot files are never served or downloaded): built apps get history-route fallback.
        if (spa) await fs.writeFile(path.join(temporary, '.site.json'), JSON.stringify({ spa: true }) + '\n', { flag: 'wx', mode: 0o644 });
        await exclusive(async () => {
          await recover();
          const codeAfter = checkOwner(slug, user);
          // Checked inside the same serial section as the pointer switch: a newer upload always wins.
          if (guard && !guard()) throw guardError();
          await fs.rename(temporary, release);
          const mine = typeof user === 'string' ? [user] : ownerKeys(user);
          const after = user?.code === true ? codeAfter : Object.hasOwn(owners, slug) && !mine.includes(owners[slug]) ? owners[slug] : canonicalOwner(user);
          await switchSite(slug, after, `../.releases/${version}`);
        });
      } catch (error) {
        // Do not remove a release if the pointer switch already committed.
        if (await pointer(slug) !== `../.releases/${version}`) await fs.rm(release, { recursive: true, force: true });
        throw error;
      } finally { await fs.rm(temporary, { recursive: true, force: true }); }
      return { url: siteUrl(slug) };
    },
    remove: slug => exclusive(async () => {
      slug = validateSlug(slug);
      await recover();
      if (!Object.hasOwn(owners, slug)) throw new HttpError(404, '이 주소의 페이지가 없어요. 주소 이름을 확인해요.');
      await switchSite(slug, null, null);
    }),
    list: () => exclusive(async () => {
      const result = [];
      for (const slug of Object.keys(owners)) {
        const target = await pointer(slug);
        const stat = await fs.stat(path.resolve(sites, target));
        let spa = false;
        try { spa = JSON.parse(await fs.readFile(path.join(path.resolve(sites, target), '.site.json'), 'utf8')).spa === true; } catch {}
        result.push({ slug, url: siteUrl(slug), updatedAt: stat.mtime.toISOString(), owner: ownerType(owners[slug]), spa });
      }
      return result.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    }),
    /** Every regular file of the published release, for the download-as-zip route. */
    files: slug => exclusive(async () => {
      slug = validateSlug(slug);
      if (!Object.hasOwn(owners, slug)) return null;
      const base = path.resolve(sites, await pointer(slug));
      const result = [];
      const walk = async (directory, prefix) => {
        for (const entry of (await fs.readdir(directory, { withFileTypes: true })).sort((a, b) => a.name.localeCompare(b.name))) {
          if (entry.name.startsWith('.')) continue;
          if (entry.isDirectory()) await walk(path.join(directory, entry.name), `${prefix}${entry.name}/`);
          else if (entry.isFile()) result.push({ name: prefix + entry.name, data: await fs.readFile(path.join(directory, entry.name)) });
        }
      };
      await walk(base, '');
      return result;
    }),
    spa: slug => exclusive(async () => {
      slug = validateSlug(slug);
      if (!Object.hasOwn(owners, slug)) return false;
      try { return JSON.parse(await fs.readFile(path.join(path.resolve(sites, await pointer(slug)), '.site.json'), 'utf8')).spa === true; }
      catch { return false; }
    }),
    open: (slug, name) => exclusive(async () => {
      slug = validateSlug(slug);
      if (!Object.hasOwn(owners, slug)) return null;
      safePath(name);
      if (name.split('/').some(part => part.startsWith('.'))) return null;
      const target = await pointer(slug);
      let destination = path.resolve(sites, target);
      try {
        for (const part of name.split('/')) {
          destination = path.join(destination, part);
          const stat = await fs.lstat(destination);
          if (stat.isSymbolicLink()) return null;
        }
        const handle = await fs.open(destination, constants.O_RDONLY | constants.O_NOFOLLOW);
        const stat = await handle.stat();
        if (!stat.isFile()) { await handle.close(); return null; }
        // The descriptor survives an upload/delete even when the old release is removed.
        return { handle, stat, version: path.basename(target) };
      } catch (error) {
        if (['ENOENT', 'ENOTDIR', 'ELOOP'].includes(error.code)) return null;
        throw error;
      }
    }),
  };
}
